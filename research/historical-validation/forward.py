"""Frozen internal forward recorder. No production credentials or trading APIs."""
import argparse
from datetime import datetime, timezone
import hashlib
import json
import os
from pathlib import Path
import time
import tempfile
import urllib.parse
import urllib.request
from features import history_features, predict
from labels import KRAKEN_PAIRS, corroboration, outcome, parse_kraken
from research import DAY, epoch

def digest(raw): return hashlib.sha256(raw).hexdigest()
def encoded(value): return json.dumps(value,sort_keys=True,separators=(',',':'),allow_nan=False).encode()

def write_once(path, value):
    path.parent.mkdir(parents=True,exist_ok=True)
    wrapped={**value,'record_sha256':digest(encoded(value))}
    temporary=None
    try:
        with tempfile.NamedTemporaryFile(mode='wb',dir=path.parent,prefix='.pending-',delete=False) as file:
            temporary=Path(file.name);file.write(encoded(wrapped));file.flush();os.fsync(file.fileno())
        if os.name=='nt':
            os.rename(temporary,path)  # Windows rename is atomic and refuses an existing destination.
        else:
            os.link(temporary,path)  # POSIX rename would overwrite; link is atomic and no-replace.
        return True
    except FileExistsError:return False
    finally:
        if temporary is not None:temporary.unlink(missing_ok=True)

def read_record(path):
    value=json.loads(path.read_bytes());expected=value.pop('record_sha256')
    if digest(encoded(value))!=expected:raise ValueError('Record integrity mismatch')
    return value

def locked(root):
    lock=json.loads((root/'lock.json').read_bytes())
    required={'forward.py','features.py','labels.py','research.py','model.json','plan.json'}
    if set(lock['files'])!=required:raise ValueError('Invalid frozen file set')
    for name,expected in lock['files'].items():
        if digest((root/name).read_bytes())!=expected:raise ValueError('Frozen artifact changed: '+name)
    plan=json.loads((root/'plan.json').read_bytes());model=json.loads((root/'model.json').read_bytes())
    if epoch(plan['decision_start'])<=lock['frozen_at'] or plan['horizon_days']!=30 or any(p not in KRAKEN_PAIRS for p in plan['products']):
        raise ValueError('Invalid prospective protocol')
    return plan,model,lock

def parse_primary(raw,asof):
    if not isinstance(raw,list):raise ValueError('Unexpected primary response')
    bars={}
    import math
    for row in raw:
        if not isinstance(row,list) or len(row)!=6 or any(isinstance(v,bool) or not isinstance(v,(float,int)) or not math.isfinite(v) for v in row):raise ValueError('Malformed primary candle')
        at,low,high,opened,close,volume=row
        if at!=int(at) or at%DAY:raise ValueError('Non-daily primary candle')
        if at+DAY>asof:continue
        if volume<=0:continue
        if min(low,high,opened,close)<=0 or not low<=min(opened,close)<=max(opened,close)<=high:raise ValueError('Invalid primary OHLC')
        if at in bars and bars[at]!=row:raise ValueError('Conflicting primary duplicate')
        bars[int(at)]=row
    return bars

def fetch_bundle(root,product,now,deadline):
    folder=root/'sources'/datetime.fromtimestamp(now,timezone.utc).date().isoformat()/product
    cached=folder/'bundle.json'
    if cached.exists():
        bundle=read_record(cached)
        for kind,record in bundle['sources'].items():
            if record.get('sha256'):
                raw_path=folder/f"{kind}-{record['sha256']}.json"
                if digest(raw_path.read_bytes())!=record['sha256']:raise ValueError('Cached source bytes changed')
        return bundle
    folder.mkdir(parents=True,exist_ok=True)
    day=int(now//DAY)*DAY
    params=urllib.parse.urlencode({'granularity':DAY,'start':datetime.fromtimestamp(day-220*DAY,timezone.utc).isoformat(),'end':datetime.fromtimestamp(day,timezone.utc).isoformat()})
    urls={'primary':f'https://api.exchange.coinbase.com/products/{product}/candles?{params}',
          'secondary':f'https://api.kraken.com/0/public/OHLC?pair={KRAKEN_PAIRS[product][0]}&interval=1440'}
    bundle={'product':product,'primary':{},'secondary':{},'sources':{}}
    for kind,url in urls.items():
        remaining=deadline-time.monotonic()
        if remaining<2:raise TimeoutError('Collection budget exhausted')
        try:
            request=urllib.request.Request(url,headers={'User-Agent':'MotiveFX-internal-forward-research/1.0','Accept':'application/json'})
            with urllib.request.urlopen(request,timeout=min(12,remaining)) as response:raw=response.read(2_000_001)
            if len(raw)>2_000_000:raise ValueError('Oversized public response')
            observed_at=time.time()
            parser=parse_primary if kind=='primary' else lambda value,at:parse_kraken(value,product,at)
            bars=parser(json.loads(raw),observed_at)
            if not bars:raise ValueError('No completed bars')
            raw_path=folder/f'{kind}-{digest(raw)}.json'
            if not raw_path.exists():raw_path.write_bytes(raw)
            bundle[kind]={str(at):bar for at,bar in bars.items()}
            bundle['sources'][kind]={'url':url,'sha256':digest(raw),'observed_at':observed_at}
        except Exception as error:
            bundle['sources'][kind]={'url':url,'error':type(error).__name__}
        time.sleep(1)
    if not bundle['primary']:raise ValueError('Primary source unavailable')
    bundle['captured_at']=time.time()
    write_once(cached,bundle)
    return read_record(cached)

def bars_from(bundle,kind):return {int(at):row for at,row in bundle.get(kind,{}).items()}

def record_forecast(root,product,bundle,model,plan,lock,recorded_at):
    day=datetime.fromtimestamp(recorded_at,timezone.utc).date().isoformat()
    path=root/'forecasts'/day/f'{product}.json'
    if path.exists():return False
    if not epoch(plan['decision_start'])<=recorded_at<epoch(plan['decision_end_exclusive']):return False
    if bundle['captured_at']>recorded_at or datetime.fromtimestamp(bundle['captured_at'],timezone.utc).date().isoformat()!=day:raise ValueError('Source was not captured before this UTC-date forecast')
    features=history_features(bars_from(bundle,'primary'),recorded_at,max_age=26*3600)
    if features is None:return False
    prediction={'predicted_class':'flat','research_score':None,'output_status':'stablecoin baseline control'} if product in plan['stablecoin_controls'] else predict(model,features['values'])
    secondary=bars_from(bundle,'secondary').get(features['entry_bar_at'])
    return write_once(path,{'product':product,'recorded_at':recorded_at,'due_at':recorded_at+30*DAY,
                            'model_sha256':lock['files']['model.json'],'protocol_sha256':lock['files']['plan.json'],'protocol':plan['id'],
                            'features':features,**prediction,'secondary_entry_price':secondary[4] if secondary else None,
                            'source_observed_at':bundle['captured_at'],'source_digests':{k:v.get('sha256') for k,v in bundle['sources'].items()}})

def close_at(bars,cutoff):
    dates=[at for at in bars if at+DAY<=cutoff and cutoff-(at+DAY)<=DAY]
    if not dates:return None
    at=max(dates);return bars[at]

def settle(root,forecasts,bundles,now):
    for forecast in forecasts:
        if forecast['due_at']>now:continue
        key=f"{int(forecast['recorded_at'])}-{forecast['product']}.json"
        path=root/'withheld-labels'/key
        if path.exists() or forecast['product'] not in bundles:continue
        bundle=bundles[forecast['product']]
        exit_bar=close_at(bars_from(bundle,'primary'),forecast['due_at'])
        if exit_bar is None:continue
        primary=outcome(forecast['features']['entry_price'],exit_bar[4])
        if primary is None:continue
        other=close_at(bars_from(bundle,'secondary'),forecast['due_at'])
        quality=corroboration(forecast['features']['entry_price'],exit_bar[4],forecast['secondary_entry_price'],other[4] if other else None)
        write_once(path,{'product':forecast['product'],'recorded_at':forecast['recorded_at'],'due_at':forecast['due_at'],
                         'model_sha256':forecast['model_sha256'],'protocol_sha256':forecast['protocol_sha256'],'observed_at':now,'entry_price':forecast['features']['entry_price'],
                         'exit_price':exit_bar[4],'exit_available_at':exit_bar[0]+DAY,**primary,'quality':quality,
                         'price_basis':'Completed Coinbase USD daily-close proxy, not execution prices',
                         'source_digests':{k:v.get('sha256') for k,v in bundle['sources'].items()}})

def status(root,plan,now):
    predictions=list((root/'forecasts').glob('*/*.json'));labels=list((root/'withheld-labels').glob('*.json'))
    completed_days=max(0,int((min(now,epoch(plan['decision_end_exclusive']))-epoch(plan['decision_start']))//DAY))
    completed_through=epoch(plan['decision_start'])+completed_days*DAY
    prior_captures=sum(epoch(path.parent.name)<completed_through for path in predictions)
    return {'checked_at':now,'protocol':plan['id'],'captured_forecasts':len(predictions),'mature_label_records':len(labels),
            'missing_forecasts_past_dates':max(0,completed_days*len(plan['products'])-prior_captures),
            'phase':'BEFORE_TEST_START' if now<epoch(plan['decision_start']) else 'COLLECTING' if now<epoch(plan['decision_end_exclusive']) else 'WAITING_FOR_LABELS' if now<epoch(plan['metrics_release_after']) else 'FINAL_REPORT_AVAILABLE',
            'accuracy':None,'metrics_withheld_until':plan['metrics_release_after'],'production_promotion':False,
            'host_limit':plan['host_limit']}

def final_report(root,plan,model,now):
    if now<epoch(plan['metrics_release_after']):
        return {'withheld':True,'accuracy':None,'release_after':plan['metrics_release_after']}
    forecasts=[read_record(path) for path in (root/'forecasts').glob('*/*.json')]
    labels={(row['product'],row['recorded_at']):row for row in [read_record(path) for path in (root/'withheld-labels').glob('*.json')]}
    expected=json.loads((root/'lock.json').read_bytes())['files']
    for row in forecasts+list(labels.values()):
        if row['model_sha256']!=expected['model.json'] or row['protocol_sha256']!=expected['plan.json']:
            raise ValueError('Mixed experiment artifacts')
    pairs=[]
    for forecast in forecasts:
        label=labels.get((forecast['product'],forecast['recorded_at']))
        if label and forecast['model_sha256']==label['model_sha256'] and forecast['protocol_sha256']==label['protocol_sha256'] and forecast['product'] not in plan['stablecoin_controls']:
            pairs.append((forecast,label))
    def metrics(values,constant=None):
        if not values:return {'n':0,'macro_asset_accuracy':None,'balanced_class_accuracy':None}
        per_asset={}
        for product in sorted({f['product'] for f,_ in values}):
            rows=[(f,l) for f,l in values if f['product']==product]
            per_asset[product]={'n':len(rows),'accuracy':sum((constant or f['predicted_class'])==l['class'] for f,l in rows)/len(rows)}
        recalls=[]
        for label in ['down','flat','up']:
            rows=[(f,l) for f,l in values if l['class']==label]
            if rows:recalls.append(sum((constant or f['predicted_class'])==label for f,_ in rows)/len(rows))
        return {'n':len(values),'macro_asset_accuracy':sum(row['accuracy'] for row in per_asset.values())/len(per_asset),
                'balanced_class_accuracy':sum(recalls)/len(recalls),'observed_class_count':len(recalls),'by_asset':per_asset}
    primary=metrics(pairs);corroborated=metrics([(f,l) for f,l in pairs if l['quality']=='CORROBORATED'])
    independent_blocks=len({int((f['recorded_at']-epoch(plan['decision_start']))//(30*DAY)) for f,_ in pairs})
    directional=[f for f in forecasts if f['product'] not in plan['stablecoin_controls']]
    return {'withheld':False,'scope':'Frozen internal price-reference candidate, not original Motive Signal accuracy',
            'captured_directional_forecasts':len(directional),'unresolved_directional_labels':len(directional)-len(pairs),
            'primary_label_coverage':len(pairs)/len(directional) if directional else None,
            'corroborated_label_coverage':corroborated['n']/len(directional) if directional else None,
            'status':status(root,plan,now),'primary_valid':primary,'corroborated_only':corroborated,
            'disputed_labels':sum(l['quality']=='DISPUTED' for _,l in pairs),
            'fixed_baselines':{label:metrics(pairs,label) for label in ['up','flat','down']},
            'frozen_majority_baseline':metrics(pairs,model['majority_class']),
            'nonoverlap_date_blocks':independent_blocks,'independent_ci':None,
            'uncertainty':'A 90-day window contains too few independent 30-day date blocks for a reliable confidence interval.',
            'production_promotion':False,'calibrated_forecast_ready':False}

def run(root):
    plan,model,lock=locked(root);now=time.time()
    # No network before the future window, after its final report gate, or at 00:00–00:15 UTC.
    active=epoch(plan['decision_start'])<=now<epoch(plan['metrics_release_after']) and now%DAY>=900
    if active:
        forecasts=[read_record(path) for path in (root/'forecasts').glob('*/*.json')]
        day=datetime.fromtimestamp(now,timezone.utc).date().isoformat()
        needs=set(f['product'] for f in forecasts if f['due_at']<=now and not (root/'withheld-labels'/f"{int(f['recorded_at'])}-{f['product']}.json").exists())
        if now<epoch(plan['decision_end_exclusive']):needs.update(p for p in plan['products'] if not (root/'forecasts'/day/f'{p}.json').exists())
        attempts=root/'attempts'/day
        attempts.mkdir(parents=True,exist_ok=True)
        if needs and len(list(attempts.glob('*.json')))<2:
            write_once(attempts/f'{len(list(attempts.glob("*.json")))+1}.json',{'started_at':now})
            deadline=time.monotonic()+180;bundles={}
            products=list(plan['products']);shift=int(now//DAY)%len(products);products=products[shift:]+products[:shift]
            for product in products:
                if product not in needs:continue
                try:
                    bundle=fetch_bundle(root,product,now,deadline);bundles[product]=bundle
                    record_forecast(root,product,bundle,model,plan,lock,time.time())
                except Exception as error:
                    write_once(root/'failures'/day/f'{product}-{len(list(attempts.glob("*.json")))}.json',{'at':time.time(),'product':product,'error':type(error).__name__})
            settle(root,forecasts,bundles,time.time())
        elif needs:
            # Existing same-day observed bundles may settle a just-matured horizon without new requests.
            bundles={}
            for product in needs:
                path=root/'sources'/day/product/'bundle.json'
                if path.exists():bundles[product]=read_record(path)
            settle(root,forecasts,bundles,now)
    value=status(root,plan,time.time());(root/'status.json').write_bytes(encoded(value))
    return value

def main():
    parser=argparse.ArgumentParser();parser.add_argument('--root',type=Path,required=True);parser.add_argument('--status',action='store_true');parser.add_argument('--report',action='store_true');parser.add_argument('--probe',action='store_true')
    args=parser.parse_args();root=args.root.resolve();plan,model,_=locked(root)
    if args.status:print(json.dumps(status(root,plan,time.time())));return
    if args.report:print(json.dumps(final_report(root,plan,model,time.time())));return
    if args.probe:
        bundle=fetch_bundle(root/'preflight','BTC-USD',time.time(),time.monotonic()+40)
        available=history_features(bars_from(bundle,'primary'),time.time(),max_age=26*3600)
        print(json.dumps({'preflight_only':True,'feature_contract_valid':available is not None,'secondary_available':bool(bundle['secondary']),'test_forecasts_written':False}));return
    lock_path=root/'running.lock'
    try:
        fd=os.open(lock_path,os.O_WRONLY|os.O_CREAT|os.O_EXCL)
    except FileExistsError:
        if time.time()-lock_path.stat().st_mtime>600:
            lock_path.unlink()  # Only our disposable, bounded-runtime lock file; no data deletion.
            fd=os.open(lock_path,os.O_WRONLY|os.O_CREAT|os.O_EXCL)
        else:return
    os.close(fd)
    try:print(json.dumps(run(root)))
    finally:lock_path.unlink(missing_ok=True)

if __name__=='__main__':main()
