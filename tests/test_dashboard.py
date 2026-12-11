from pathlib import Path
from streamlit.testing.v1 import AppTest

def test_actual_dashboard_forecast_and_invalidation():
    app=AppTest.from_file(str(Path(__file__).resolve().parents[1]/'app.py')).run(timeout=30)
    assert not app.exception and app.session_state['result'] is None
    next(b for b in app.button if b.label=='Run forecast evaluation').click().run(timeout=90)
    assert not app.exception and app.session_state['result']['metadata']['horizon_days']==30
    assert any('Forecast computed' in s.value for s in app.success)
    app.slider[0].set_value(14).run()
    assert app.session_state['result'] is None
    app.radio[0].set_value('Private CSV upload').run()
    assert not app.exception and any('Upload a date/revenue CSV' in i.value for i in app.info)
