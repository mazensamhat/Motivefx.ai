"""Use consumed history for development only; never reads prospective labels."""
import argparse
from collections import Counter
import hashlib
import json
from pathlib import Path
from features import CLASSES, FEATURE_NAMES, history_features
from labels import outcome
from research import DAY, epoch, load_candles

def samples(candles):
    rows=[]
    cutoff=epoch('2027-01-01')
    for product,bars in sorted(candles.items()):
        if product=='USDT-USD':continue
        for asof in range(epoch('2020-01-01'),cutoff,7*DAY):
            due=asof+30*DAY
            if due>=cutoff or due-DAY not in bars:continue
            features=history_features(bars,asof)
            if features is None:continue
            label=outcome(features['entry_price'],bars[due-DAY][4])
            if label is None:continue
            rows.append({'product':product,'asof':asof,'due':due,'features':features['values'],'class':label['class']})
    return rows

def split(rows,start,end):
    # Purge labels crossing the validation boundary; no fold-future scaling.
    return ([row for row in rows if row['due']<start-DAY],
            [row for row in rows if start<=row['asof']<end and row['due']<end])

def metric(rows,predictions):
    if not rows:return None
    asset=[];recalls=[]
    for product in sorted({row['product'] for row in rows}):
        pairs=[(row,prediction) for row,prediction in zip(rows,predictions) if row['product']==product]
        asset.append(sum(row['class']==prediction for row,prediction in pairs)/len(pairs))
    for label in CLASSES:
        pairs=[(row,prediction) for row,prediction in zip(rows,predictions) if row['class']==label]
        if pairs:recalls.append(sum(prediction==label for _,prediction in pairs)/len(pairs))
    return {'macro_asset_accuracy':sum(asset)/len(asset),'balanced_class_accuracy':sum(recalls)/len(recalls),'n':len(rows)}

def fit(rows,c,balanced,forest_depth=None):
    # Both are already installed locally. No automatic installation or remote model.
    from sklearn.linear_model import LogisticRegression
    from sklearn.preprocessing import StandardScaler
    scaler=StandardScaler().fit([row['features'] for row in rows])
    if forest_depth is None:
        classifier=LogisticRegression(C=c,class_weight='balanced' if balanced else None,max_iter=1000,solver='lbfgs')
    else:
        from sklearn.ensemble import RandomForestClassifier
        classifier=RandomForestClassifier(n_estimators=64,max_depth=forest_depth,min_samples_leaf=15,max_features=.8,random_state=2718,n_jobs=1)
    classifier.fit(scaler.transform([row['features'] for row in rows]),[row['class'] for row in rows])
    if list(classifier.classes_)!=CLASSES:raise ValueError('All three training classes required')
    return scaler,classifier

def train(source,output):
    manifest_bytes=(source/'internal-history/manifest.json').read_bytes()
    candles,checks=load_candles(source/'internal-history',json.loads(manifest_bytes))
    rows=samples(candles)
    reports=[]
    configurations=[(c,b,None) for c in [.05,.2,1.0] for b in [False,True]]+[(1.0,False,depth) for depth in [3,5]]
    for c,balanced,forest_depth in configurations:
        folds=[]
        for year in [2022,2023,2024,2025,2026]:
            train_rows,validation=split(rows,epoch(f'{year}-01-01'),epoch(f'{year+1}-01-01'))
            if len(train_rows)<100 or len(validation)<30:continue
            scaler,classifier=fit(train_rows,c,balanced,forest_depth)
            predictions=classifier.predict(scaler.transform([row['features'] for row in validation])).tolist()
            candidate=metric(validation,predictions)
            baselines={label:metric(validation,[label]*len(validation)) for label in CLASSES}
            folds.append({'year':year,'training_n':len(train_rows),'candidate':candidate,'fixed_baselines':baselines})
        if len(folds)<3:raise ValueError('Insufficient chronological development folds')
        reports.append({'C':c,'balanced':balanced,'forest_depth':forest_depth,'folds':folds,
                        'mean_macro_asset_accuracy':sum(f['candidate']['macro_asset_accuracy'] for f in folds)/len(folds),
                        'mean_balanced_class_accuracy':sum(f['candidate']['balanced_class_accuracy'] for f in folds)/len(folds)})
    chosen=sorted(reports,key=lambda row:(-row['mean_macro_asset_accuracy'],-row['mean_balanced_class_accuracy'],row['C'],row['balanced']))[0]
    scaler,classifier=fit(rows,chosen['C'],chosen['balanced'],chosen['forest_depth'])
    model={'version':'CRYPTO_SHADOW_CLASSIFIER_V1','features':FEATURE_NAMES,'classes':CLASSES,
           'mean':scaler.mean_.tolist(),'scale':scaler.scale_.tolist(),
           'model_kind':'forest' if chosen['forest_depth'] else 'logit',
           'source_manifest_sha256':hashlib.sha256(manifest_bytes).hexdigest(),'training_rows':len(rows),
           'historical_labels_cutoff':'2027-01-01T00:00:00Z','status':'frozen hypothesis; no fresh test outcomes yet',
           'score_definition':'50 + 50*(up output - down output); uncalibrated research score, not live Motive Signal',
           'majority_class':Counter(row['class'] for row in rows).most_common(1)[0][0]}
    if chosen['forest_depth']:
        model['trees']=[{'left':tree.tree_.children_left.tolist(),'right':tree.tree_.children_right.tolist(),'feature':tree.tree_.feature.tolist(),'threshold':tree.tree_.threshold.tolist(),'value':[v[0].tolist() for v in tree.tree_.value]} for tree in classifier.estimators_]
    else:
        model.update(coef=classifier.coef_.tolist(),intercept=classifier.intercept_.tolist())
    output.mkdir(parents=True,exist_ok=True)
    with (output/'model.json').open('x',encoding='utf-8') as file:json.dump(model,file,indent=2)
    report={'interpretation':'Development only: 2025–2026 were already inspected and are no longer held-out tests',
            'checks':checks,'selected':{'C':chosen['C'],'balanced':chosen['balanced'],'forest_depth':chosen['forest_depth']},'candidates':reports,
            'future_test_accuracy':None,'customer_promotion':False}
    (output/'development-report.json').write_text(json.dumps(report,indent=2)+'\n',encoding='utf-8')
    print(json.dumps({'training_rows':len(rows),'selected':report['selected'],'development_macro_accuracy':chosen['mean_macro_asset_accuracy'],'fresh_test_accuracy':None}))

if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('--source',type=Path,required=True);parser.add_argument('--output',type=Path,required=True)
    args=parser.parse_args();train(args.source,args.output)
