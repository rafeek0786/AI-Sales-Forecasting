"""Bounded loopback/RAM-only adapter around unchanged sales algorithms."""
from __future__ import annotations
from concurrent.futures import ThreadPoolExecutor
from contextlib import asynccontextmanager
from dataclasses import dataclass, field
from datetime import datetime, timezone, date
import ipaddress, json, math, secrets, threading, time
from pathlib import Path
from urllib.parse import urlsplit
import pandas as pd
from fastapi import FastAPI, HTTPException, Request, Response
from fastapi.responses import JSONResponse, FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, ConfigDict, Field
from starlette.concurrency import run_in_threadpool
from starlette.datastructures import UploadFile
from starlette.formparsers import MultiPartParser, MultiPartException
from .data import DataError, demo, validate, read_csv, daily, safe_csv
from .forecasting import forecast
from .reporting import json_report, html_report

MAX_BYTES=15*1024*1024
MAX_REQUEST=MAX_BYTES+256*1024
COOKIE='sales_session'
NOW=lambda:datetime.now(timezone.utc).isoformat()
MISSING=('Reject gaps','Explicitly treat missing days as zero sales')
LIMITATIONS=['Synthetic demonstration revenue is not actual business evidence.',
 'Uploaded data is user supplied and not independently verified.',
 'Forecasts are estimates, not guarantees. Intervals are model-based only where supported.',
 'Selection uses training-only rolling windows; final chronological holdout is not used for selection.',
 'Missing dates are not observations; zero filling requires an explicit assumption.',
 'Currency is a user-supplied units label; no exchange-rate conversion is performed.',
 'Partial calendar months and years are not extrapolated.']

class BodyTooLarge(Exception):
    pass


class LocalBoundary:
    """Reject remote/DNS-rebound/cross-site traffic before session data is read."""
    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope['type'] not in ('http', 'websocket'):
            return await self.app(scope, receive, send)
        if scope['type'] == 'websocket':
            return await send({'type': 'websocket.close', 'code': 1008})
        headers = {k.decode('latin1').lower(): v.decode('latin1') for k, v in scope['headers']}
        host = headers.get('host', '')
        try:
            parsed = urlsplit('http://' + host)
            valid_host = parsed.hostname in ('localhost', '127.0.0.1', '::1') and parsed.path == '' and not parsed.query and not parsed.fragment and parsed.username is None and parsed.password is None
            if parsed.port is not None and not 1 <= parsed.port <= 65535:
                valid_host = False
            peer = scope.get('client', ('', 0))[0]
            valid_peer = ipaddress.ip_address(peer).is_loopback
        except (ValueError, TypeError):
            valid_host = valid_peer = False
        if sum(k.lower() == b'host' for k, _ in scope['headers']) != 1 or not valid_host or not valid_peer:
            return await JSONResponse({'detail': 'Loopback host and client required.'}, status_code=403)(scope, receive, send)
        if any(k.startswith('x-forwarded-') or k == 'forwarded' for k in headers):
            return await JSONResponse({'detail': 'Proxy headers are not trusted.'}, status_code=403)(scope, receive, send)
        expected_origin = scope.get('scheme', 'http') + '://' + host
        if headers.get('origin') is not None and headers['origin'] != expected_origin:
            return await JSONResponse({'detail': 'Same-origin requests only.'}, status_code=403)(scope, receive, send)
        if headers.get('sec-fetch-site') == 'cross-site':
            return await JSONResponse({'detail': 'Cross-site requests refused.'}, status_code=403)(scope, receive, send)
        try:
            if int(headers.get('content-length', '0')) > MAX_REQUEST:
                return await JSONResponse({'detail': 'Request exceeds the 15 MB upload limit.'}, status_code=413)(scope, receive, send)
        except ValueError:
            return await JSONResponse({'detail': 'Invalid content length.'}, status_code=400)(scope, receive, send)
        total = 0
        started = False

        async def bounded_receive():
            nonlocal total
            event = await receive()
            if event['type'] == 'http.request':
                total += len(event.get('body', b''))
                if total > MAX_REQUEST:
                    raise BodyTooLarge()
            return event

        async def secured_send(event):
            nonlocal started
            if event['type'] == 'http.response.start':
                started = True
                extra = [(b'x-content-type-options', b'nosniff'), (b'x-frame-options', b'DENY'), (b'referrer-policy', b'no-referrer')]
                extra.append((b'content-security-policy', b"default-src 'self'; connect-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; base-uri 'none'; object-src 'none'; frame-ancestors 'none'; form-action 'self'"))
                if scope['path'].startswith('/api/'):
                    extra.append((b'cache-control', b'no-store'))
                event = {**event, 'headers': list(event.get('headers', [])) + extra}
            await send(event)
        try:
            return await self.app(scope, bounded_receive, secured_send)
        except BodyTooLarge:
            if not started:
                return await JSONResponse({'detail': 'Request exceeds the 15 MB upload limit.'}, status_code=413)(scope, receive, send)



@dataclass
class Session:
    sid:str=field(default_factory=lambda:secrets.token_urlsafe(32))
    csrf:str=field(default_factory=lambda:secrets.token_urlsafe(32))
    touched:float=field(default_factory=time.monotonic)
    dataset_id:str=''
    revision:str=''
    source:str=''
    name:str=''
    frame:pd.DataFrame|None=None
    scope:dict=field(default_factory=dict)
    result:dict|None=None
    job:dict=field(default_factory=lambda:{'status':'idle'})

def load(session,frame,source,name):
    frame=validate(frame)
    if frame.memory_usage(deep=True).sum()>32*1024*1024:raise DataError('Dataset exceeds the 32 MB in-memory bound. Narrow the CSV.')
    if (frame['product']=='All products').any():raise DataError('Rename the literal product All products in your CSV; this name is reserved for the aggregate scope.')
    session.frame=frame
    session.dataset_id=secrets.token_hex(12)
    session.source,session.name=source,name
    session.scope={'product':'All products','start':str(frame.date.min().date()),'end':str(frame.date.max().date()),'horizon':30,'missing':MISSING[0],'currency':'Revenue units'}
    invalidate(session)

def invalidate(session):
    session.revision=secrets.token_hex(12)
    session.result=None
    if session.job.get('status')!='running':session.job={'status':'idle'}

class Store:
    def __init__(self,max_sessions,ttl):
        if not 1<=max_sessions<=4 or not 1<=ttl<=1800:raise ValueError('Use 1–4 sessions and 1–1800 seconds idle TTL.')
        self.max_sessions,self.ttl=max_sessions,ttl
        self.sessions={};self.lock=threading.RLock();self.worker=threading.Lock();self.upload=threading.Lock()
        self.executor=ThreadPoolExecutor(max_workers=1,thread_name_prefix='sales-forecast')
    def get(self,request,create=False):
        now=time.monotonic()
        for key,s in list(self.sessions.items()):
            if now-s.touched>self.ttl and s.job.get('status')!='running':del self.sessions[key]
        s=self.sessions.get(request.cookies.get(COOKIE))
        if s is None and create:
            if len(self.sessions)>=self.max_sessions:raise HTTPException(429,'Local session limit reached; wait for idle expiry.')
            s=Session();load(s,demo(),'synthetic_demo','Synthetic demonstration · seed 42');self.sessions[s.sid]=s
        if s is None:raise HTTPException(401,'Workspace expired. Reload to create a new local session.')
        s.touched=now
        if request.method not in ('GET','HEAD','OPTIONS') and not secrets.compare_digest(request.headers.get('x-csrf-token',''),s.csrf):raise HTTPException(403,'Missing or invalid workspace CSRF token.')
        return s

def scoped(s,scope=None):
    q=scope or s.scope
    frame=s.frame.loc[s.frame.date.between(pd.Timestamp(q['start']),pd.Timestamp(q['end']))]
    if q['product']!='All products':frame=frame.loc[frame['product']==q['product']]
    return frame

def records(frame):return json.loads(frame.to_json(orient='records',date_format='iso'))

def history(s):
    frame=scoped(s)
    index=pd.date_range(s.scope['start'],s.scope['end'],freq='D')
    sums=frame.groupby('date').revenue.sum().reindex(index)
    observed=sums.notna()
    gaps=int((~observed).sum())
    values=sums.fillna(0) if s.scope['missing']==MISSING[1] else sums
    return pd.DataFrame({'timestamp':index,'revenue':values.values,'observed':observed.values}),gaps

def periods(frame,freq):
    output=[]
    for period,part in frame.groupby(frame.date.dt.to_period(freq)):
        observed=int(part.date.nunique());calendar=int((period.end_time.normalize()-period.start_time).days+1)
        output.append({'period':str(period),'revenue':float(part.revenue.sum()),'observed_days':observed,'calendar_days':calendar,'complete':observed==calendar})
    return output

def public_result(s):
    if s.result is None:return None
    return {**s.result,'forecast':records(s.result['forecast']),'validation':records(s.result['validation'])}

def payload(s):
    frame=scoped(s);hist,gaps=history(s)
    error=None
    if frame.empty:error='No transactions in the applied scope.'
    elif gaps and s.scope['missing']==MISSING[0]:error=f'{gaps} {"day has" if gaps==1 else "days have"} no records. Supply complete history or explicitly choose the zero-sales assumption.'
    elif len(hist)<90:error='Forecasting requires at least 90 daily observations in the applied scope.'
    products=[]
    for product,part in frame.groupby('product',sort=True):
        products.append({'product':product,'revenue':float(part.revenue.sum()),'quantity':float(part.quantity.sum()) if 'quantity' in part else None,'transactions':len(part)})
    return {'csrf_token':s.csrf,'dataset':{'id':s.dataset_id,'source':s.source,'name':s.name,'rows':len(s.frame),'columns':list(s.frame.columns),'date_start':str(s.frame.date.min().date()),'date_end':str(s.frame.date.max().date())},
     'scope':s.scope.copy(),'summary':{'revenue':float(frame.revenue.sum()),'mean_daily_revenue':None if hist.revenue.isna().any() else float(hist.revenue.mean()),'transactions':len(frame),'units':float(frame.quantity.sum()) if 'quantity' in frame else None,'observed_days':int(hist.observed.sum()),'calendar_days':len(hist),'missing_days':gaps},
     'history':records(hist),'history_error':error,
     'analytics':{'monthly':periods(frame,'M'),'yearly':periods(frame,'Y'),'products':products,'weekday':[{'weekday':int(day),'revenue':float(part.revenue.sum())} for day,part in frame.groupby(frame.date.dt.dayofweek)]},
     'forecast':public_result(s),'filters':{'products':['All products',*sorted(s.frame['product'].unique().tolist())],'date_start':str(s.frame.date.min().date()),'date_end':str(s.frame.date.max().date())},
     'limits':{'upload_bytes':MAX_BYTES,'rows':50000,'columns':20,'history_days':1095,'horizon_days':90,'sessions':4},'limitations':LIMITATIONS}

class Config(BaseModel):
    model_config=ConfigDict(extra='forbid',allow_inf_nan=False)
    product:str|None=Field(None,min_length=1,max_length=100)
    start:date|None=None
    end:date|None=None
    horizon:int|None=Field(None,ge=1,le=90,strict=True)
    missing:str|None=None
    currency:str|None=Field(None,min_length=1,max_length=32)

class Dataset(BaseModel):
    model_config=ConfigDict(extra='forbid')
    mode:str='demo'

def apply_config(s,body):
    changes=body.model_dump(exclude_unset=True)
    if any(v is None for v in changes.values()):raise DataError('Configuration values cannot be null.')
    q={**s.scope,**{k:str(v) if k in ('start','end') else v for k,v in changes.items()}}
    if q['product'] not in ['All products',*s.frame['product'].unique()]:raise DataError('Unknown product.')
    if q['missing'] not in MISSING:raise DataError('Select an explicit supported missing-day policy.')
    if not q['currency'].strip() or any(ord(c)<32 for c in q['currency']):raise DataError('Currency label must be printable, 1–32 characters.')
    if not str(s.frame.date.min().date())<=q['start']<=q['end']<=str(s.frame.date.max().date()):raise DataError('Date range must be ordered and within the dataset bounds.')
    if q!=s.scope:s.scope=q;invalidate(s)


async def memory_upload(request):
    """Authenticate before calling this. Never roll private uploads onto OS temp."""
    if request.headers.get('content-type', '').split(';', 1)[0].strip().lower() != 'multipart/form-data':
        raise HTTPException(415, 'Use a multipart CSV upload.')
    parser = MultiPartParser(request.headers, request.stream(), max_files=1, max_fields=0, max_part_size=8192)
    # Per-instance, not a process-wide parser change. The streaming boundary caps
    # the entire request below this threshold, so SpooledTemporaryFile stays RAM.
    parser.spool_max_size = MAX_REQUEST + 1
    try:
        form = await parser.parse()
    except MultiPartException as error:
        raise HTTPException(422, 'Invalid multipart upload; use exactly one CSV file.') from error
    try:
        allowed = {'file'}
        if any(name not in allowed for name, _ in form.multi_items()) or len(form.getlist('file')) != 1:
            raise HTTPException(422, 'Use exactly one file field; unexpected multipart fields are not accepted.')
        file = form.get('file')
        if not isinstance(file, UploadFile):
            raise HTTPException(422, 'A CSV file is required.')
        return await file.read(MAX_BYTES + 1)
    finally:
        await form.close()



def create_app(*,max_sessions=4,ttl=1800,frontend_dir:Path|None=None):
    store=Store(max_sessions,ttl)
    @asynccontextmanager
    async def lifespan(app):
        yield
        store.executor.shutdown(wait=True,cancel_futures=True)
        store.sessions.clear()
    app=FastAPI(title='MarketMind AI – Small Business Sales Intelligence Platform',docs_url=None,redoc_url=None,openapi_url=None,lifespan=lifespan)
    app.state.store=store
    app.add_middleware(LocalBoundary)
    @app.exception_handler(DataError)
    async def invalid(request,error):return JSONResponse({'detail':str(error)},status_code=422)
    @app.exception_handler(BodyTooLarge)
    async def oversized(request,error):return JSONResponse({'detail':'Request exceeds the 15 MB upload limit.'},status_code=413)
    @app.get('/api/health')
    def health():return {'status':'ready','mode':'loopback_only','storage':'bounded memory only'}
    @app.get('/api/state')
    def state(request:Request,response:Response):
        with store.lock:
            s=store.get(request,True)
            response.set_cookie(COOKIE,s.sid,httponly=True,samesite='strict',path='/api',max_age=ttl,secure=False)
            return payload(s)
    @app.post('/api/dataset')
    def dataset(body:Dataset,request:Request):
        with store.lock:
            s=store.get(request)
            if body.mode!='demo':raise DataError('Use mode=demo or upload a CSV.')
            load(s,demo(),'synthetic_demo','Synthetic demonstration · seed 42')
            return payload(s)
    @app.post('/api/config')
    def configure(body:Config,request:Request):
        with store.lock:
            s=store.get(request);apply_config(s,body);return payload(s)
    @app.post('/api/upload')
    async def upload(request:Request):
        with store.lock:s=store.get(request);revision=s.revision
        if not store.upload.acquire(False):raise HTTPException(409,'A CSV operation is already running.')
        try:
            raw=await memory_upload(request)
            frame=await run_in_threadpool(read_csv,raw)
            with store.lock:
                if store.sessions.get(s.sid) is not s or s.revision!=revision:raise HTTPException(409,'Workspace changed; the older upload was discarded.')
                load(s,frame,'uploaded_private','Private uploaded CSV · local session')
                return payload(s)
        finally:store.upload.release()
    @app.get('/api/transactions')
    def transactions(request:Request,search:str='',product:str|None=None,start:date|None=None,end:date|None=None,page:int=1,page_size:int=10):
        if len(search)>100 or not 1<=page<=50000 or not 1<=page_size<=100:raise DataError('Use search ≤100 characters, positive page, and page size 1–100.')
        with store.lock:
            s=store.get(request);q=s.scope.copy()
            changes=Config(product=product,start=start,end=end).model_dump(exclude_none=True)
            q.update({k:str(v) if k in ('start','end') else v for k,v in changes.items()})
            if q['product'] not in ['All products',*s.frame['product'].unique()]:raise DataError('Unknown product.')
            if not str(s.frame.date.min().date())<=q['start']<=q['end']<=str(s.frame.date.max().date()):raise DataError('Invalid date range.')
            frame=scoped(s,q)
            if search:frame=frame.loc[frame['product'].str.contains(search,case=False,regex=False)]
            total=len(frame);part=frame.iloc[(page-1)*page_size:page*page_size].copy()
            part.insert(0,'record_id',[f'SI-{i+1:05d}' for i in part.index])
            return {'items':records(part),'total':total,'page':page,'pages':math.ceil(total/page_size),'page_size':page_size,'scope':q,'source':s.source}
    @app.post('/api/forecast')
    def start_forecast(request:Request):
        with store.lock:
            s=store.get(request);hist,gaps=history(s)
            # Call the original daily validator, preserving its missing-data policy.
            frame=scoped(s)
            series,_=daily(frame,missing=s.scope['missing'])
            expected=pd.date_range(s.scope['start'],s.scope['end'],freq='D')
            series=series.reindex(expected)
            if series.isna().any():
                if s.scope['missing']==MISSING[0]:raise DataError('Selected range includes days without transactions. Choose complete history or explicitly assume zero sales.')
                series=series.fillna(0)
            if not 90<=len(series)<=1095:raise DataError('Forecasting requires 90–1,095 daily observations.')
            if not store.worker.acquire(False):raise HTTPException(409,'One forecasting job is already running; wait before retrying.')
            revision=s.revision;scope=s.scope.copy();dataset_id=s.dataset_id;source=s.source
            s.result=None
            job={'status':'running','id':secrets.token_hex(12),'dataset_id':dataset_id,'started_at':NOW()}
            s.job=job
            def run():
                try:
                    result=forecast(series.copy(),scope['horizon'])
                    result['metadata']={**result['metadata'],'dataset_id':dataset_id,'dataset_source':source,'scope':scope,'missing_days_explicitly_zero_filled':gaps if scope['missing']==MISSING[1] else 0}
                    with store.lock:
                        if store.sessions.get(s.sid) is not s or s.revision!=revision:s.job={**job,'status':'discarded','finished_at':NOW(),'detail':'Scope changed; stale forecast was discarded.'}
                        else:s.result=result;s.job={**job,'status':'completed','finished_at':NOW()}
                except Exception as error:
                    with store.lock:s.job={**job,'status':'failed','finished_at':NOW(),'detail':str(error) if isinstance(error,(DataError,ValueError)) else 'Forecast failed; data was preserved.','error_type':type(error).__name__}
                finally:store.worker.release()
            try:store.executor.submit(run)
            except RuntimeError:store.worker.release();raise HTTPException(503,'Forecast worker unavailable during shutdown.')
            return dict(job)
    @app.get('/api/job')
    def job(request:Request):
        with store.lock:return dict(store.get(request).job)
    @app.get('/api/export/{kind}')
    def export(kind:str,request:Request):
        with store.lock:
            s=store.get(request)
            if kind=='sample.csv':content,media=safe_csv(demo()),'text/csv'
            elif kind in ('historical.csv','transactions.csv'):
                frame=history(s)[0] if kind=='historical.csv' else scoped(s).copy()
                frame=frame.assign(dataset_source=s.source,currency_units=s.scope['currency'],scope_product=s.scope['product'],scope_start=s.scope['start'],scope_end=s.scope['end'],missing_day_policy=s.scope['missing'])
                content,media=safe_csv(frame),'text/csv'
            elif kind in ('forecast.csv','comparison.csv','evaluation.json','report.html'):
                if s.result is None:raise HTTPException(409,'Generate a successful forecast for the current applied scope before exporting.')
                result=s.result;gaps=history(s)[1]
                if kind in ('forecast.csv','comparison.csv'):
                    frame=result['forecast'].copy() if kind=='forecast.csv' else pd.DataFrame(result['comparison'])
                    content=safe_csv(frame.assign(dataset_source=s.source,currency_units=s.scope['currency'],scope_product=s.scope['product'],scope_start=s.scope['start'],scope_end=s.scope['end'],missing_day_policy=s.scope['missing'],generated_at_utc=result['metadata']['generated_at_utc'],selected_model=result['selected_model']))
                    media='text/csv'
                elif kind=='evaluation.json':content,media=json_report(result,s.source,s.scope['currency'],gaps if s.scope['missing']==MISSING[1] else 0),'application/json'
                else:content,media=html_report(result,s.source,s.scope['currency'],gaps if s.scope['missing']==MISSING[1] else 0),'text/html'
            else:raise HTTPException(404,'Unknown export format.')
            return Response(content,media_type=media,headers={'Content-Disposition':f'attachment; filename="sales_{kind}"'})
    @app.delete('/api/session')
    def clear(request:Request,response:Response):
        with store.lock:
            s=store.get(request);invalidate(s);del store.sessions[s.sid]
            response.delete_cookie(COOKIE,path='/api')
            return {'status':'cleared','detail':'RAM-only workspace cleared. Already running native computation finishes privately and is discarded.'}
    build=frontend_dir or Path(__file__).resolve().parents[1]/'frontend'/'dist'
    if (build/'assets').is_dir():app.mount('/assets',StaticFiles(directory=build/'assets'),name='assets')
    @app.get('/{path:path}')
    def frontend(path:str):
        if path.startswith('api/') or '..' in Path(path).parts or '\\' in path:raise HTTPException(404,'Unknown path.')
        if not (build/'index.html').is_file():return JSONResponse({'detail':'Build the frontend before opening the application.'},status_code=503)
        candidate=(build/path).resolve()
        if build.resolve() in candidate.parents and candidate.is_file():return FileResponse(candidate)
        return FileResponse(build/'index.html',headers={'Cache-Control':'no-cache'})
    return app

app=create_app()
