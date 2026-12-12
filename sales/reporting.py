import json,html
import pandas as pd
from .data import safe_csv

def report(result,source,currency,gaps):
    return {'edition':'Rebuilt portfolio edition','source':source,'currency_units':currency,'missing_days_explicitly_zero_filled':gaps,
        'selected_model':result['selected_model'],'metadata':result['metadata'],'comparison':result['comparison'],
        'notes':result['notes'],'failed_candidates':result['failures'],
        'forecast':json.loads(result['forecast'].to_json(orient='records',date_format='iso'))}

def json_report(result,source,currency,gaps):return json.dumps(report(result,source,currency,gaps),indent=2).encode()
def html_report(result,source,currency,gaps):
    data=report(result,source,currency,gaps)
    body='<h1>MarketMind AI – Small Business Sales Intelligence Platform</h1><p>'+html.escape(source)+' · Revenue units: '+html.escape(currency)+'</p>'
    body+='<p>Selected: '+html.escape(result['selected_model'])+'; actual rolling/holdout evaluation. No guarantee of future sales.</p>'
    body+=pd.DataFrame(result['comparison']).to_html(index=False,escape=True)+result['forecast'].to_html(index=False,escape=True)
    body+='<pre>'+html.escape(json.dumps({k:v for k,v in data.items() if k!='forecast'},indent=2))+'</pre>'
    return ('<!doctype html><meta charset="utf-8"><title>MarketMind AI – Small Business Sales Intelligence Platform</title><style>body{font:16px system-ui;max-width:1050px;margin:40px auto;color:#192e4b}table{border-collapse:collapse;width:100%}td,th{padding:8px;border:1px solid #ccc}pre{white-space:pre-wrap}</style>'+body).encode()
