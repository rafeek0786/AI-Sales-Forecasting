import hashlib,time
import pandas as pd
import plotly.graph_objects as go
import plotly.express as px
import streamlit as st
from sales.data import demo,validate,read_csv,daily,safe_csv,DataError
from sales.forecasting import forecast
from sales.reporting import json_report,html_report

st.set_page_config(page_title='MarketMind AI – Small Business Sales Intelligence Platform',page_icon='↗',layout='wide')
st.markdown('''<style>.stApp{background:#f4f6fb}header[data-testid="stHeader"]{background:transparent}
[data-testid="stSidebar"]{background:#162d50}[data-testid="stSidebar"] *{color:#ecf2fc}
[data-testid="stSidebar"] input,[data-testid="stSidebar"] button *,[data-testid="stSidebar"] button{color:#192e4b}
.hero{padding:30px 34px;background:linear-gradient(115deg,#162d50,#275c98);color:white;border-radius:18px;margin:8px 0 20px}.hero h1{color:white;font-size:38px}.hero p{color:#dce9fb;max-width:760px}.tag{letter-spacing:2px;font-size:12px;font-weight:700;color:#f7d088}
[data-testid="stMetric"]{background:white;border:1px solid #dde4f0;border-radius:14px;padding:17px}[data-testid="stMetricValue"]{font-size:30px}
[data-testid="stCaptionContainer"]{color:#526782}[data-testid="stSidebar"] [data-testid="stCaptionContainer"] *{color:#c8d9f0}
</style>''',unsafe_allow_html=True)
with st.sidebar:
    st.title('MarketMind AI – Small Business Sales Intelligence Platform');st.caption('FORECAST · UNDERSTAND · PLAN');st.divider()
    source=st.radio('Data source',['Synthetic demo','Private CSV upload'])
    upload=st.file_uploader('Sales dataset CSV',type=['csv']) if source=='Private CSV upload' else None
    currency=st.selectbox('Revenue units (no conversion)',['Demo units','INR','USD','EUR','Other units'])
    st.caption('Local CPU processing · No paid API\n\nRebuilt portfolio edition')
if source=='Private CSV upload' and upload is None:st.info('Upload a date/revenue CSV to begin. Nothing is sent to an external model API.');st.stop()
try:frame=validate(demo()) if source=='Synthetic demo' else read_csv(upload.getvalue())
except DataError as error:st.error(str(error));st.stop()
provenance='Explicit synthetic sales demonstration; not actual business records' if source=='Synthetic demo' else 'Private uploaded sales data; local processing'
with st.sidebar:
    product=st.selectbox('Forecast scope',['All products',*sorted(frame['product'].unique())])
    missing=st.selectbox('Missing calendar days',['Reject gaps','Explicitly treat missing days as zero sales'])
    horizon=st.slider('Forecast horizon (days)',1,90,30)
    st.download_button('Download synthetic sample',safe_csv(demo()),file_name='synthetic_sales.csv',mime='text/csv',on_click='ignore')
try:series,gaps=daily(frame,product,missing)
except DataError as error:st.error(str(error));st.stop()
fingerprint=hashlib.sha256(pd.util.hash_pandas_object(frame,index=True).values.tobytes()+f'{product}|{missing}|{horizon}|{source}'.encode()).hexdigest()
if st.session_state.get('fingerprint')!=fingerprint:st.session_state.fingerprint=fingerprint;st.session_state.result=None
result=st.session_state.get('result')
scoped=frame if product=='All products' else frame[frame['product']==product]
st.markdown('<div class="hero"><div class="tag">SMALL BUSINESS · SALES INTELLIGENCE</div><h1>A clearer view of what comes next.</h1><p>Explore actual sales history, compare forecasting methods honestly, and turn evidence into practical planning.</p></div>',unsafe_allow_html=True)
st.caption(provenance+' · Scope: '+product+' · Revenue: '+currency)
if gaps:st.warning(f'{gaps} missing days explicitly treated as zero sales. This is an assumption, not an observed measurement.')
a,b,c,d=st.columns(4)
a.metric('Recorded revenue',f'{series.sum():,.0f}');b.metric('Daily average',f'{series.mean():,.1f}');c.metric('Observed calendar days',len(series));d.metric('Products in scope',scoped['product'].nunique())
tabs=st.tabs(['Sales overview','Forecast lab','Product performance','Reports & methods'])

def style(fig):
    fig.update_layout(paper_bgcolor='rgba(0,0,0,0)',plot_bgcolor='rgba(0,0,0,0)',font_color='#263e5c',margin=dict(t=30,l=10,r=10,b=20));return fig

with tabs[0]:
    st.subheader('Your revenue, over time')
    fig=go.Figure(go.Scatter(x=series.index,y=series.values,name='Historical daily revenue',line_color='#236bce',fill='tozeroy'))
    fig.update_yaxes(title='Revenue · '+currency);st.plotly_chart(style(fig),width='stretch')
    left,right=st.columns(2)
    monthly=scoped.assign(month=scoped.date.dt.to_period('M').astype(str)).groupby('month').revenue.sum().reset_index()
    with left:
        st.subheader('Monthly performance');st.plotly_chart(style(px.bar(monthly,x='month',y='revenue',color_discrete_sequence=['#236bce'])),width='stretch')
        st.caption('First/last months may be partial. Totals are not annualized.')
    with right:
        st.subheader('A planning perspective')
        if len(series)>=56:
            prior=series.iloc[-56:-28].sum();current=series.iloc[-28:].sum()
            if prior>0:
                change=(current/prior-1)*100;st.metric('Latest 28-day revenue change',f'{change:+.1f}%')
                st.write('Against the preceding 28 observed calendar days. '+('Review stock and staffing capacity; validate demand before committing spend.' if change>0 else 'Review product demand, pricing and service feedback before changing your plan.'))
            else:st.info('Growth percentage unavailable: preceding 28-day revenue is zero.')
        st.write('Treat forecasts as scenarios. Promotions, holidays, stockouts and pricing changes can invalidate extrapolation.')
        st.caption('No purchasing, pricing or customer action is performed automatically.')
    with st.expander('Inspect validated local records'):st.dataframe(scoped.head(100),hide_index=True,width='stretch');st.caption('Preview limited to 100 rows; all validated scoped records are used.')

with tabs[1]:
    st.subheader('Forecasts with a fair test')
    st.write('Three rolling windows inside training history choose the method. A separate final chronological holdout reports errors. Then the selected method is refitted to all available history.')
    if st.button('Run forecast evaluation',type='primary'):
        try:
            with st.spinner('Fitting actual models and testing chronological windows…'):
                start=time.perf_counter();st.session_state.result=forecast(series,horizon);st.session_state.elapsed=time.perf_counter()-start
            st.rerun()
        except (DataError,ValueError) as error:st.error('Forecast unavailable: '+str(error))
    if result:
        st.success('Forecast computed. Selected: '+result['selected_model'])
        selected=next(row for row in result['comparison'] if row['model']==result['selected_model'])
        left,middle,right=st.columns(3);left.metric('Holdout MAE',f"{selected['mae']:,.2f}");middle.metric('Holdout RMSE',f"{selected['rmse']:,.2f}");right.metric('Holdout sMAPE',f"{selected['smape_percent']:.2f}%")
        st.dataframe(pd.DataFrame(result['comparison']).round(3),hide_index=True,width='stretch')
        st.caption(f"{result['metadata']['training_days']} training days · {result['metadata']['holdout_days']} holdout days · measured {st.session_state.elapsed:.2f} s · errors in selected revenue units, sMAPE in percent")
        future=result['forecast'];fig=go.Figure()
        fig.add_trace(go.Scatter(x=series.index,y=series.values,name='Historical observations',line_color='#236bce'))
        if 'lower_95' in future:
            fig.add_trace(go.Scatter(x=future.timestamp,y=future.upper_95,line_width=0,name='95% upper bound',showlegend=False))
            fig.add_trace(go.Scatter(x=future.timestamp,y=future.lower_95,line_width=0,fill='tonexty',fillcolor='rgba(222,153,52,.18)',name='95% model interval'))
        fig.add_trace(go.Scatter(x=future.timestamp,y=future.forecast_revenue,name='Forecast (not observed)',line=dict(color='#bc791e',dash='dash')))
        fig.update_yaxes(title='Revenue · '+currency);st.plotly_chart(style(fig),width='stretch')
        st.subheader('Untouched holdout evidence')
        validation=result['validation'];st.plotly_chart(style(px.line(validation,x='timestamp',y=['actual','forecast'],color_discrete_sequence=['#236bce','#bc791e'])),width='stretch')
        for note in result['notes']:st.info(note)
        for model,message in result['failures'].items():st.warning(model+' unavailable: '+message)
        st.caption('Statistical forecasts are conditional estimates, not guarantees or calibrated business commitments.')
    else:st.info('At least 90 complete daily observations are needed. No forecast exists until computation succeeds.')

with tabs[2]:
    st.subheader('What contributes to revenue?')
    summary=scoped.groupby('product',as_index=False).agg(revenue=('revenue','sum'),recorded_days=('date','nunique')).sort_values('revenue',ascending=False)
    total=summary.revenue.sum();summary['revenue_share_percent']=summary.revenue/total*100 if total else 0
    st.plotly_chart(style(px.bar(summary,x='product',y='revenue',color_discrete_sequence=['#236bce'])),width='stretch');st.dataframe(summary,hide_index=True,width='stretch')
    if 'quantity' in scoped:st.metric('Recorded units sold',f'{scoped.quantity.sum():,.0f}')
    else:st.info('Quantity unavailable: no quantity column was provided. Revenue is not a unit count.')
    if not summary.empty and total>0:st.write('Highest recorded revenue contribution: '+str(summary.iloc[0]['product'])+'. Review margin, stock and customer demand before prioritizing it; revenue alone does not establish profitability.')

with tabs[3]:
    st.subheader('A report with its assumptions attached')
    st.write('Weekly seasonal naive, calendar-feature Ridge regression and ARIMA (1,1,1). No random temporal split, future-feature fitting or hidden missing-day interpolation.')
    st.warning('Synthetic performance is not validation on real business data. Missing-day assumptions and interval limitations travel with the report.')
    if result:
        export=result['forecast'].assign(source=provenance,product_scope=product,revenue_units=currency,model=result['selected_model'],generated_at_utc=result['metadata']['generated_at_utc'],assumed_zero_days=gaps)
        st.download_button('Download forecast CSV',safe_csv(export),file_name='sales_forecast.csv',mime='text/csv',on_click='ignore')
        st.download_button('Download evaluation JSON',json_report(result,provenance+' · Scope: '+product,currency,gaps),file_name='sales_evaluation.json',mime='application/json',on_click='ignore')
        st.download_button('Download HTML report',html_report(result,provenance+' · Scope: '+product,currency,gaps),file_name='sales_report.html',mime='text/html',on_click='ignore')
    else:st.info('Run a successful evaluation to enable forecast/report downloads.')
st.divider();st.caption('MarketMind AI – Small Business Sales Intelligence Platform · Rebuilt portfolio edition · Forecast with evidence, decide with care')
