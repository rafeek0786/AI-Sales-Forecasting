import json
import numpy as np
import pandas as pd
import pytest
from sales.data import demo,validate,daily,read_csv,safe_csv,DataError
from sales.forecasting import forecast,infer,errors,METHODS
from sales.reporting import json_report,html_report

@pytest.fixture(scope='module')
def evaluated():
    series,_=daily(demo());return series,forecast(series,14)

def test_synthetic_reproducible_and_product_totals():
    frame=validate(demo());series,gaps=daily(frame)
    assert frame.equals(validate(demo())) and gaps==0 and len(series)==240
    assert series.sum()==frame.revenue.sum()
    coffee,_=daily(frame,'Coffee');assert coffee.sum()==frame[frame['product']=='Coffee'].revenue.sum()

def test_gap_policy_is_explicit():
    frame=demo();frame=frame[frame.date!='2025-01-02']
    with pytest.raises(DataError):daily(frame)
    series,gaps=daily(frame,missing='Explicitly treat missing days as zero sales')
    assert gaps==1 and series.loc['2025-01-02']==0

def test_real_evaluation_and_future_timestamps(evaluated):
    series,result=evaluated
    assert result['selected_model']==min(result['comparison'],key=lambda row:row['training_rolling_mae'])['model']
    assert result['metadata']['training_days']+result['metadata']['holdout_days']==len(series)
    assert result['forecast'].timestamp.min()>series.index.max()
    assert result['validation'].timestamp.max()==series.index.max()
    assert len(result['forecast'])==14
    for row in result['comparison']:assert all(np.isfinite(row[key]) and row[key]>=0 for key in ('mae','rmse','smape_percent','training_rolling_mae'))

def test_changing_only_holdout_does_not_change_selection(evaluated):
    series,result=evaluated;changed=series.copy();changed.iloc[-result['metadata']['holdout_days']:]*=5
    different=forecast(changed,14)
    assert different['selected_model']==result['selected_model']
    assert [r['training_rolling_mae'] for r in different['comparison']]==pytest.approx([r['training_rolling_mae'] for r in result['comparison']])

def test_intervals_are_only_supported_where_fitted():
    series,_=daily(demo())
    simple,notes=infer(series,10,METHODS[0]);assert 'lower_95' not in simple and any('No statistically' in n for n in notes)
    try:arima,notes=infer(series,10,METHODS[2])
    except DataError as error:assert 'converge' in str(error);return
    assert (arima.lower_95<=arima.forecast_revenue).all() and (arima.upper_95>=arima.forecast_revenue).all()

@pytest.mark.parametrize('bad',['dates','negative','missing-column','nonfinite'])
def test_invalid_input_rejected(bad):
    frame=demo()
    if bad=='dates':frame.loc[0,'date']='invalid'
    elif bad=='negative':frame.loc[0,'revenue']=-1
    elif bad=='missing-column':frame=frame.drop(columns='revenue')
    else:frame['revenue']=frame.revenue.astype(float);frame.loc[0,'revenue']=np.inf
    with pytest.raises(DataError):validate(frame)

def test_resource_and_history_bounds():
    with pytest.raises(DataError):read_csv(b'x'*16*1024*1024)
    series,_=daily(demo())
    for invalid in (series.head(20),series.iloc[::-1],series.drop(series.index[8])):
        with pytest.raises(DataError):forecast(invalid)
    with pytest.raises(DataError):forecast(series,91)

def test_reports_contain_actual_results_and_safe_text(evaluated):
    _,result=evaluated;report=json.loads(json_report(result,'Synthetic test','Demo units',0))
    assert report['comparison']==result['comparison'] and len(report['forecast'])==14
    assert b'&lt;script&gt;' in html_report(result,'<script>','units',0)
    assert "'=1+1" in safe_csv(pd.DataFrame({'product':['=1+1']})).decode()

def test_zero_sales_error_metrics_are_defined():
    assert errors([0,0],[0,0])=={'mae':0,'rmse':0,'smape_percent':0}

def test_iso_dates_use_explicit_utc_days_and_reject_ambiguous_strings():
    frame=pd.DataFrame({'date':['2025-01-01T23:30:00-05:00'],'revenue':[10]})
    assert validate(frame).date.iloc[0]==pd.Timestamp('2025-01-02')
    frame['date']='01/02/2025'
    with pytest.raises(DataError):validate(frame)
