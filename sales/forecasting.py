"""Train-only rolling selection, untouched chronological holdout, then refit."""
from datetime import datetime,timezone
import warnings
import numpy as np
import pandas as pd
import sklearn,statsmodels
from sklearn.linear_model import Ridge
from statsmodels.tsa.arima.model import ARIMA
from statsmodels.tools.sm_exceptions import ConvergenceWarning
from .data import DataError

METHODS=('Weekly seasonal naive','Calendar ridge','ARIMA (1,1,1)')

def features(dates,origin):
    t=(dates-origin).days.to_numpy()/365
    return np.column_stack([t,*[(dates.dayofweek==day).astype(float) for day in range(7)]])

def infer(series,horizon,method):
    future=pd.date_range(series.index[-1]+pd.Timedelta(days=1),periods=horizon,freq='D')
    interval=None;notes=[]
    if method==METHODS[0]:values=np.resize(series.values[-7:],horizon)
    elif method==METHODS[1]:
        fitted=Ridge(alpha=1).fit(features(series.index,series.index[0]),series.values)
        values=fitted.predict(features(future,series.index[0]))
    elif method==METHODS[2]:
        with warnings.catch_warnings(record=True) as caught:
            warnings.simplefilter('always',ConvergenceWarning)
            fitted=ARIMA(series,order=(1,1,1),enforce_stationarity=True,enforce_invertibility=True).fit(method_kwargs={'maxiter':100})
        if not fitted.mle_retvals.get('converged',False) or any(issubclass(w.category,ConvergenceWarning) for w in caught):raise DataError('ARIMA did not converge; no forecast is presented for this model.')
        result=fitted.get_forecast(steps=horizon);values=np.asarray(result.predicted_mean)
        interval=np.asarray(result.conf_int(alpha=.05))
        notes.append('95% model-based ARIMA interval assumes the fitted process remains applicable; it is not a guarantee.')
    else:raise DataError('Unsupported forecasting method.')
    values=np.asarray(values,dtype=float)
    if not np.isfinite(values).all():raise DataError('Forecast contains invalid values.')
    out=pd.DataFrame({'timestamp':future,'forecast_revenue':np.maximum(values,0)})
    if (values<0).any():notes.append('Negative forecast revenue was clipped at zero and is disclosed; this changes the model distribution.')
    if interval is not None:
        if not np.isfinite(interval).all():raise DataError('Forecast interval is invalid.')
        out['lower_95']=np.maximum(interval[:,0],0);out['upper_95']=np.maximum(interval[:,1],0)
        notes.append('Revenue interval bounds are clipped at zero where necessary.')
    else:notes.append('No statistically calibrated confidence interval is available for this method.')
    return out,notes

def errors(actual,predicted):
    actual=np.asarray(actual);predicted=np.asarray(predicted);difference=actual-predicted
    denominator=np.abs(actual)+np.abs(predicted)
    return {'mae':float(np.mean(np.abs(difference))),'rmse':float(np.sqrt(np.mean(difference**2))),
        'smape_percent':float(np.mean(np.divide(200*np.abs(difference),denominator,out=np.zeros_like(difference,dtype=float),where=denominator!=0)))}

def forecast(series,horizon=30):
    if not isinstance(series,pd.Series) or not isinstance(series.index,pd.DatetimeIndex) or len(series)<90 or len(series)>1095:raise DataError('Forecasting requires 90–1,095 daily observations.')
    if not 1<=horizon<=90:raise DataError('Horizon must be 1–90 days.')
    if not series.index.is_unique or not series.index.equals(pd.date_range(series.index[0],periods=len(series),freq='D')):raise DataError('Historical observations must be unique, ordered and equally spaced daily.')
    if not np.isfinite(series.values).all() or (series<0).any():raise DataError('History must contain finite nonnegative revenue.')
    holdout=min(28,max(14,len(series)//5));training=series.iloc[:-holdout];test=series.iloc[-holdout:]
    comparison=[];validation={};failures={}
    for method in METHODS:
        try:
            rolling=[]
            for back in (21,14,7):
                prefix=training.iloc[:-back];actual=training.iloc[-back:len(training)-back+7 if back>7 else None]
                predicted,_=infer(prefix,7,method);rolling.append(errors(actual.values,predicted.forecast_revenue.values)['mae'])
            predicted,_=infer(training,holdout,method)
            comparison.append({'model':method,'training_rolling_mae':float(np.mean(rolling)),**errors(test.values,predicted.forecast_revenue.values)})
            validation[method]=pd.DataFrame({'timestamp':test.index,'actual':test.values,'forecast':predicted.forecast_revenue.values})
        except (DataError,ValueError,np.linalg.LinAlgError) as error:failures[method]=str(error)
    if not comparison:raise DataError('All candidate models failed; no forecast generated.')
    selected=min(comparison,key=lambda row:row['training_rolling_mae'])['model']
    future,notes=infer(series,horizon,selected)
    return {'selected_model':selected,'comparison':comparison,'validation':validation[selected], 'forecast':future,'notes':notes,'failures':failures,
        'metadata':{'generated_at_utc':datetime.now(timezone.utc).isoformat(),'history_start':str(series.index[0].date()),'history_end':str(series.index[-1].date()),'history_days':len(series),'training_days':len(training),'holdout_days':holdout,'horizon_days':horizon,'selection':'Lowest MAE across three seven-day rolling windows inside training history; final chronological holdout untouched for selection','statsmodels_version':statsmodels.__version__,'sklearn_version':sklearn.__version__}}
