import json
import threading
import time
from io import BytesIO

import pandas as pd
import pytest
from fastapi.testclient import TestClient
import sales.api as api
from sales.data import demo, safe_csv, validate


def client(app):
    return TestClient(app,base_url='http://127.0.0.1',client=('127.0.0.1',50000))


@pytest.fixture
def browser():
    with client(api.create_app()) as c:
        initial=c.get('/api/state').json()
        c.headers['X-CSRF-Token']=initial['csrf_token']
        yield c


def poll(c):
    deadline=time.monotonic()+60
    while time.monotonic()<deadline:
        job=c.get('/api/job').json()
        if job['status']!='running':return job
        time.sleep(.02)
    pytest.fail('Forecast job exceeded 60 seconds')


def upload(c,frame):
    return c.post('/api/upload',files={'file':('sales.csv',frame.to_csv(index=False).encode(),'text/csv')})


def test_actual_demo_aggregates_and_pagination(browser):
    state=browser.get('/api/state').json()
    frame=validate(demo())
    assert state['dataset']['source']=='synthetic_demo'
    assert state['summary']['revenue']==pytest.approx(frame.revenue.sum())
    assert state['summary']['units']==pytest.approx(frame.quantity.sum())
    assert state['forecast'] is None and len(state['history'])==240
    assert state['analytics']['monthly'][0]['complete'] is True
    assert state['analytics']['monthly'][-1]['complete'] is False
    rows=browser.get('/api/transactions?page=2&page_size=7&search=Coffee').json()
    assert rows['total']==240 and len(rows['items'])==7
    assert all(r['product']=='Coffee' for r in rows['items'])
    assert browser.get('/api/transactions?page_size=101').status_code==422
    assert browser.get('/api/transactions?product=unknown').status_code==422


@pytest.mark.parametrize('headers',[
    {'Host':'attacker.test'}, {'Host':'localhost?evil'}, {'Origin':'https://evil.example'},
    {'X-Forwarded-For':'127.0.0.1'}, {'Forwarded':'for=127.0.0.1'}, {'Sec-Fetch-Site':'cross-site'}])
def test_security_boundary(browser,headers):
    assert browser.get('/api/state',headers=headers).status_code==403


def test_nonloopback_refused():
    with TestClient(api.create_app(),base_url='http://127.0.0.1',client=('192.168.0.2',1)) as c:
        assert c.get('/api/state').status_code==403


def test_csrf_sessions_ttl_and_capacity():
    app=api.create_app(max_sessions=1,ttl=1)
    with client(app) as one,client(app) as two:
        state=one.get('/api/state')
        assert 'HttpOnly' in state.headers['set-cookie'] and 'SameSite=strict' in state.headers['set-cookie']
        assert one.post('/api/config',json={'horizon':14}).status_code==403
        assert two.get('/api/state').status_code==429
        assert two.get('/api/export/sample.csv').status_code==401
        session=next(iter(app.state.store.sessions.values()));session.touched-=2
        assert one.get('/api/job').status_code==401
        assert two.get('/api/state').status_code==200


def test_session_isolation_and_clear(browser):
    app=browser.app
    with client(app) as other:
        state=other.get('/api/state').json()
        assert state['csrf_token']!=browser.get('/api/state').json()['csrf_token']
        assert browser.post('/api/config',json={'currency':'GBP','product':'Coffee'}).status_code==200
        assert other.get('/api/state').json()['scope']['currency']=='Revenue units'
        assert browser.delete('/api/session').status_code==200
        assert browser.get('/api/job').status_code==401


def test_private_upload_missing_history_and_units(browser):
    frame=demo(90).drop(columns='quantity')
    frame=frame[frame.date!='2025-01-02']
    response=upload(browser,frame);assert response.status_code==200,response.text
    state=response.json()
    assert state['dataset']['source']=='uploaded_private'
    assert state['summary']['units'] is None
    assert state['summary']['missing_days']==1
    assert state['summary']['mean_daily_revenue'] is None
    assert state['history'][1]['revenue'] is None and state['history'][1]['observed'] is False
    assert '1 day has no records' in state['history_error']
    assert browser.post('/api/forecast').status_code==422
    changed=browser.post('/api/config',json={'missing':api.MISSING[1]}).json()
    assert changed['history'][1]=={'timestamp':'2025-01-02T00:00:00.000','revenue':0.0,'observed':False}
    history=pd.read_csv(BytesIO(browser.get('/api/export/historical.csv').content))
    assert history.loc[1,'observed']==False
    assert history.loc[1,'missing_day_policy']==api.MISSING[1]


@pytest.mark.parametrize('config',[
    {'horizon':0},{'horizon':91},{'horizon':True},{'horizon':None},{'currency':' '},
    {'missing':'guess'},{'product':'unavailable'},{'start':'2025-02-02','end':'2025-01-01'},
    {'start':'2024-01-01'},{'unknown':True}])
def test_invalid_configuration_preserves_scope(browser,config):
    old=browser.get('/api/state').json()['scope']
    assert browser.post('/api/config',json=config).status_code==422
    assert browser.get('/api/state').json()['scope']==old


def test_upload_validation_and_reserved_product(browser):
    old=browser.get('/api/state').json()['dataset']['id']
    frame=demo(90);frame.loc[0,'product']='All products'
    assert upload(browser,frame).status_code==422
    assert browser.post('/api/upload',files={'file':('bad.csv',b'date,revenue\nnot-a-date,5')}).status_code==422
    assert browser.post('/api/upload',files={'file':('bad.csv',b'date,revenue\n2025-01-01,-1')}).status_code==422
    assert browser.post('/api/upload',content=b'x',headers={'Content-Type':'text/plain'}).status_code==415
    assert browser.post('/api/upload',files={'file':('ok.csv',b'date,revenue\n2025-01-01,4')},data={'unexpected':'x'}).status_code==422
    assert browser.get('/api/state').json()['dataset']['id']==old


def test_upload_authenticated_before_multipart(browser,monkeypatch):
    def forbidden(*args,**kwargs):raise AssertionError('unauthenticated body parser was called')
    monkeypatch.setattr(api.MultiPartParser,'parse',forbidden)
    with client(browser.app) as other:
        assert other.post('/api/upload',files={'file':('x.csv',b'private')}).status_code==401


def test_upload_never_spills_to_disk(browser,monkeypatch):
    import tempfile
    def forbidden(*args,**kwargs):raise AssertionError('private upload rolled onto disk')
    monkeypatch.setattr(tempfile.SpooledTemporaryFile,'rollover',forbidden)
    large=pd.concat([demo(90)]*50,ignore_index=True)
    large['product']='Large synthetic fixture '+('x'*70)
    assert 1024*1024<len(safe_csv(large))<api.MAX_BYTES
    assert upload(browser,large).status_code==200


def test_real_forecast_exports_and_scope_invalidation(browser):
    assert browser.post('/api/config',json={'product':'Coffee','horizon':7,'currency':'GBP'}).status_code==200
    assert browser.get('/api/export/forecast.csv').status_code==409
    started=browser.post('/api/forecast');assert started.status_code==200,started.text
    job=poll(browser);assert job['status']=='completed',job
    state=browser.get('/api/state').json();result=state['forecast']
    assert len(result['forecast'])==7 and result['metadata']['horizon_days']==7
    assert result['metadata']['scope']['product']=='Coffee'
    assert result['metadata']['dataset_source']=='synthetic_demo'
    assert result['selected_model']==min(result['comparison'],key=lambda row:row['training_rolling_mae'])['model']
    assert len(result['validation'])==result['metadata']['holdout_days']
    assert result['forecast'][0]['timestamp']>state['history'][-1]['timestamp']
    report=browser.get('/api/export/evaluation.json').json()
    assert report['selected_model']==result['selected_model'] and report['currency_units']=='GBP'
    csv=pd.read_csv(BytesIO(browser.get('/api/export/forecast.csv').content))
    assert csv.forecast_revenue.tolist()==pytest.approx([r['forecast_revenue'] for r in result['forecast']])
    assert csv.scope_product.unique().tolist()==['Coffee']
    assert 'MarketMind AI – Small Business Sales Intelligence Platform' in browser.get('/api/export/report.html').text
    assert browser.get('/api/export/comparison.csv').status_code==200
    assert browser.post('/api/config',json={'horizon':8}).json()['forecast'] is None
    assert browser.get('/api/export/forecast.csv').status_code==409


def test_background_exclusion_stale_job_and_failed_job(browser,monkeypatch):
    started=threading.Event();release=threading.Event()
    def slow(series,horizon):
        started.set();assert release.wait(5)
        return {'forecast':pd.DataFrame(),'validation':pd.DataFrame(),'metadata':{}}
    monkeypatch.setattr(api,'forecast',slow)
    assert browser.post('/api/forecast').status_code==200
    assert started.wait(2)
    try:
        assert browser.post('/api/forecast').status_code==409
        assert browser.post('/api/config',json={'product':'Tea'}).status_code==200
    finally:release.set()
    assert poll(browser)['status']=='discarded'
    assert browser.get('/api/state').json()['forecast'] is None
    def fail(*args):raise RuntimeError('private implementation traceback')
    monkeypatch.setattr(api,'forecast',fail)
    assert browser.post('/api/forecast').status_code==200
    failed=poll(browser)
    assert failed['status']=='failed' and 'private implementation' not in failed['detail']


def test_sample_scope_exports_and_csv_escape(browser):
    frame=demo(90);frame['product']='=not-a-formula'
    assert upload(browser,frame).status_code==200
    assert browser.post('/api/config',json={'currency':'<script>GBP</script>'}).status_code==200
    response=browser.get('/api/export/transactions.csv')
    assert b"'=not-a-formula" in response.content
    assert b'uploaded_private' in response.content
    assert browser.get('/api/export/sample.csv').status_code==200
    assert browser.get('/api/export/unknown.csv').status_code==404


def test_spa_routes_and_security_headers(tmp_path):
    (tmp_path/'index.html').write_text('<title>Sales</title>')
    with client(api.create_app(frontend_dir=tmp_path)) as c:
        response=c.get('/forecasting')
        assert response.status_code==200 and response.headers['x-content-type-options']=='nosniff'
        assert c.get('/api/unknown').status_code==404
        assert c.get('/%5Csecret').status_code==404
