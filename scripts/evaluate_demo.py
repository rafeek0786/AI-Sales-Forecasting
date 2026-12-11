from pathlib import Path
import sys,argparse,time,json
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from sales.data import demo,daily
from sales.forecasting import forecast
from sales.reporting import report
parser=argparse.ArgumentParser();parser.add_argument('--output',type=Path,required=True);args=parser.parse_args()
start=time.perf_counter();series,gaps=daily(demo());result=forecast(series,30)
data=report(result,'Explicit synthetic demo, seed 42; not real business validation','Demo units',gaps)
data['evaluation_wall_seconds']=round(time.perf_counter()-start,3)
args.output.parent.mkdir(parents=True,exist_ok=True);args.output.write_text(json.dumps(data,indent=2),encoding='utf-8')
print(json.dumps({'selected_model':result['selected_model'],'comparison':result['comparison'],'failed_candidates':result['failures'],'elapsed_seconds':data['evaluation_wall_seconds']},indent=2))
