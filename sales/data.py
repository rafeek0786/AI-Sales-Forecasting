from io import BytesIO
import numpy as np
import pandas as pd

class DataError(ValueError):pass

def demo(days=240,seed=42):
    if not 90<=days<=1095:raise DataError('Demo length must be 90–1,095 days.')
    rng=np.random.default_rng(seed);records=[]
    for i,date in enumerate(pd.date_range('2025-01-01',periods=days)):
        for product,price,base in [('Coffee',8,22),('Tea',6,18),('Bakery',5,28),('Merchandise',18,7)]:
            quantity=max(0,int(round(base+i*.035+5*np.sin(2*np.pi*date.dayofweek/7)+rng.normal(0,4))))
            records.append({'date':date.date().isoformat(),'product':product,'quantity':quantity,'revenue':round(quantity*price,2)})
    return pd.DataFrame(records)

def read_csv(data):
    if not data or len(data)>15*1024*1024:raise DataError('Use a nonempty UTF-8 CSV no larger than 15 MB.')
    try:frame=pd.read_csv(BytesIO(data),nrows=50001)
    except (ValueError,UnicodeError) as error:raise DataError('Invalid CSV. Use UTF-8 with date and revenue headers.') from error
    if len(frame)>50000 or len(frame.columns)>20:raise DataError('Limit is 50,000 rows and 20 columns. No silent truncation.')
    return validate(frame)

def validate(frame):
    if not {'date','revenue'}.issubset(frame):raise DataError('Required columns: date and revenue. Optional: product, quantity.')
    if not 1<=len(frame)<=50000:raise DataError('Use 1–50,000 observations.')
    out=frame[[c for c in ('date','product','quantity','revenue') if c in frame]].copy()
    dates=pd.to_datetime(out.date,errors='coerce',utc=True,format='ISO8601')
    if dates.isna().any():raise DataError('Every date must be valid ISO 8601 (YYYY-MM-DD or an ISO timestamp); missing or ambiguous dates are not guessed.')
    out['date']=dates.dt.tz_localize(None).dt.normalize()
    for column in ('revenue','quantity'):
        if column in out:
            values=pd.to_numeric(out[column],errors='coerce')
            if values.isna().any() or not np.isfinite(values).all() or (values<0).any() or (values>1e9).any():raise DataError(column+': use finite nonnegative values up to 1 billion.')
            out[column]=values
    if 'product' not in out:out['product']='All sales'
    out['product']=out['product'].fillna('Unspecified').astype(str).str.strip()
    if out['product'].nunique()>100 or out['product'].str.len().max()>100:raise DataError('Use at most 100 products with names at most 100 characters.')
    if (out.date.max()-out.date.min()).days>1094:raise DataError('Select at most 1,095 calendar days.')
    return out.sort_values('date',kind='stable').reset_index(drop=True)

def daily(frame,product='All products',missing='Reject gaps'):
    frame=validate(frame)
    if product!='All products':frame=frame.loc[frame['product']==product]
    if frame.empty:raise DataError('No records for that product.')
    series=frame.groupby('date')['revenue'].sum().sort_index().asfreq('D')
    gaps=int(series.isna().sum())
    if gaps and missing!='Explicitly treat missing days as zero sales':raise DataError(f'{gaps} days have no records. Supply complete history or explicitly choose the zero-sales assumption.')
    return series.fillna(0),gaps

def safe_csv(frame):
    out=frame.copy()
    for name in out.select_dtypes(include=['object','string']):
        out[name]=out[name].map(lambda value:"'"+value if isinstance(value,str) and value.startswith(('=','+','-','@','\t','\r')) else value)
    return out.to_csv(index=False).encode('utf-8')
