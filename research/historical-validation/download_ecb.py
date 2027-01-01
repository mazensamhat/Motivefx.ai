"""Collect free official reference-rate history; no live feeds or score backfills."""
import csv, hashlib, io, json, math, urllib.parse, urllib.request
from datetime import datetime, timezone
from pathlib import Path
ROOT=Path(__file__).resolve().parent
DATA=ROOT/'ecb-history'

def parse_reference_rows(raw, currency):
    key=f"D.{currency}.EUR.SP00.A"
    rows=[]
    missing=0
    for row in csv.DictReader(io.StringIO(raw.decode('utf-8-sig'))):
        if row.get('CURRENCY')!=currency or row.get('CURRENCY_DENOM')!='EUR' or row.get('FREQ')!='D': raise ValueError('Unexpected reference-rate identity')
        if row.get('OBS_STATUS') not in ['A',None,''] or not row.get('OBS_VALUE','').strip():
            missing+=1
            continue
        value=float(row['OBS_VALUE'])
        if not math.isfinite(value) or value<=0: raise ValueError('Invalid reference value')
        if not '2000-01-01'<=row['TIME_PERIOD']<='2026-12-31': raise ValueError('Outside requested history window')
        rows.append({'date':row['TIME_PERIOD'],'value':value,'quote':currency,'base':'EUR','source_key':key,'status':row.get('OBS_STATUS')})
    rows.sort(key=lambda row: row['date'])
    if len({row['date'] for row in rows})!=len(rows): raise ValueError('Duplicate reference observation')
    return rows, missing

def collect():
    DATA.mkdir(exist_ok=True)
    report={'source':'European Central Bank, Frankfurt am Main, Germany',
            'notice':'Reference data can be obtained free from the ECB. Parsed observations are unmodified; any future derived change calculation must be labeled.',
            'terms':'https://www.ecb.europa.eu/services/using-our-site/disclaimer/html/index.en.html',
            'usage':'Research reference observations, not executable quotes or original historical Motive Signal scores.', 'series':[]}
    for currency in ['USD','GBP','JPY']:
        key=f'D.{currency}.EUR.SP00.A'
        params=urllib.parse.urlencode({'startPeriod':'2000-01-01','endPeriod':'2026-12-31','format':'csvdata'})
        url=f'https://data-api.ecb.europa.eu/service/data/EXR/{key}?{params}'
        path=DATA/f'{currency}-per-EUR.csv'
        if path.exists(): raw=path.read_bytes()
        else:
            with urllib.request.urlopen(urllib.request.Request(url,headers={'User-Agent':'MotiveFX-research/1.0','Accept':'text/csv'}),timeout=30) as response:
                raw=response.read(5_000_001)
            if len(raw)>5_000_000: raise ValueError('Response too large')
            path.write_bytes(raw)
        rows,missing=parse_reference_rows(raw,currency)
        (DATA/f'{currency}-per-EUR.json').write_text(json.dumps(rows,indent=2)+'\n',encoding='utf-8')
        report['series'].append({'key':key,'url':url,'sha256':hashlib.sha256(raw).hexdigest(),'observations':len(rows),'excluded_unknown_or_nonfinal':missing,'first':rows[0]['date'] if rows else None,'last':rows[-1]['date'] if rows else None})
        print(key,len(rows),'observations',flush=True)
    report['retrieved_at_utc']=datetime.now(timezone.utc).isoformat()
    (DATA/'manifest.json').write_text(json.dumps(report,indent=2)+'\n',encoding='utf-8')

if __name__=='__main__': collect()
