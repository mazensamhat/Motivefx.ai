"""Bounded, read-only external collection and local reference-label expansion."""
import argparse
from collections import Counter
import hashlib
import json
from pathlib import Path
import time
import urllib.request
from labels import KRAKEN_PAIRS, crypto_labels, parse_kraken, reference_labels
from research import load_candles, epoch

def build(source, output, fetch_secondary=False):
    output.mkdir(parents=True,exist_ok=True)
    manifest=json.loads((source/'internal-history/manifest.json').read_text())
    primary,checks=load_candles(source/'internal-history',manifest)
    secondary={}; source_records=[]
    for product,(pair,_) in KRAKEN_PAIRS.items():
        path=output/f'secondary-{product}.json'
        url=f'https://api.kraken.com/0/public/OHLC?pair={pair}&interval=1440'
        if not path.exists() and fetch_secondary:
            try:
                with urllib.request.urlopen(urllib.request.Request(url,headers={'User-Agent':'MotiveFX-internal-research/1.0'}),timeout=15) as response:
                    data=response.read(2_000_001)
                if len(data)>2_000_000:
                    raise ValueError('Oversized secondary response')
                parsed=parse_kraken(json.loads(data),product,time.time())
                if not parsed: raise ValueError('No completed secondary candles')
                path.write_bytes(data)
            except Exception as error:
                source_records.append({'product':product,'url':url,'status':type(error).__name__})
            time.sleep(1)
        if path.exists():
            raw=path.read_bytes()
            secondary[product]=parse_kraken(json.loads(raw),product,time.time())
            source_records.append({'product':product,'url':url,'sha256':hashlib.sha256(raw).hexdigest(),'completed_bars':len(secondary[product])})
    cutoff=epoch('2027-01-01')
    labels=crypto_labels(primary,secondary,cutoff)
    for currency in ['USD','GBP','JPY']:
        observations=json.loads((source/f'ecb-history/{currency}-per-EUR.json').read_text())
        labels.extend(reference_labels(observations,cutoff))
    raw=''.join(json.dumps(row,separators=(',',':'))+'\n' for row in labels).encode()
    (output/'reference-labels.jsonl').write_bytes(raw)
    report={'cutoff_utc':'2027-01-01T00:00:00Z','scope':'Internal reference-price labels, not historical Motive Signal accuracy or original sports/event settlements',
            'source_checks':checks,'secondary_sources':source_records,'dataset_sha256':hashlib.sha256(raw).hexdigest(),
            'by_market':dict(Counter(row['market'] for row in labels)),
            'crypto_quality':dict(Counter(row['quality'] for row in labels if row['market']=='crypto')),
            'by_product':dict(Counter(row['product'] for row in labels)),
            'independence':'Daily 30-day returns overlap and are correlated; counts are not independent trials',
            'customer_distribution':False}
    (output/'label-report.json').write_text(json.dumps(report,indent=2)+'\n',encoding='utf-8')
    print(json.dumps({key:report[key] for key in ['by_market','crypto_quality','by_product']}))

if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('--source',type=Path,required=True);parser.add_argument('--output',type=Path,required=True);parser.add_argument('--fetch-secondary',action='store_true')
    args=parser.parse_args();build(args.source,args.output,args.fetch_secondary)
