import copy
import hashlib
import importlib.util
import json
from pathlib import Path
import tempfile
import time
import unittest
from unittest.mock import patch
from features import FEATURE_NAMES, history_features, predict
import forward
from labels import corroboration, crypto_labels, outcome, parse_kraken, reference_labels
from research import DAY, epoch
from train_forward import split

def history(asof):
    last=int(asof//DAY)*DAY-DAY
    return {at:[at,80.,120.,100.,100.+(index%7),10.] for index,at in enumerate(range(last-200*DAY,last+DAY,DAY))}

def model():
    return {'features':FEATURE_NAMES,'classes':['down','flat','up'],'mean':[0.]*7,'scale':[1.]*7,
            'coef':[[0.]*7,[0.]*7,[0.]*7],'intercept':[0.,0.,1.],'majority_class':'up'}

class LabelTests(unittest.TestCase):
    def test_missing_price_is_unknown_real_zero_return_is_flat(self):
        for value in [None,0,-1,float('nan'),True]:self.assertIsNone(outcome(value,100))
        self.assertEqual(outcome(100,100)['class'],'flat')
        self.assertEqual(outcome(100,102)['class'],'up')

    def test_cross_venue_disagreement_is_not_silently_resolved(self):
        self.assertEqual(corroboration(100,105,100.1,105.1),'CORROBORATED')
        self.assertEqual(corroboration(100,105,None,None),'PRIMARY_ONLY')
        self.assertEqual(corroboration(100,101.1,100,100.9),'DISPUTED')
        self.assertEqual(corroboration(100,105,130,135),'DISPUTED')

    def test_secondary_identity_and_uncompleted_or_no_trade_candles(self):
        at=epoch('2026-01-01')
        raw={'error':[],'result':{'XXBTZUSD':[[at,'100','102','99','101','100','2',5],[at+DAY,'100','102','99','101','100','0',0]],'last':at}}
        self.assertEqual(len(parse_kraken(raw,'BTC-USD',at+2*DAY)),1)
        self.assertEqual(len(parse_kraken(raw,'BTC-USD',at)),0)
        with self.assertRaises(ValueError):parse_kraken(raw,'ETH-USD',at+2*DAY)

    def test_labels_never_use_a_future_reference_or_unmatured_endpoint(self):
        observations=[{'date':d,'value':p,'quote':'USD','source_key':'D.USD.EUR.SP00.A'} for d,p in [('2026-01-01',1),('2026-01-30',1.1),('2026-02-03',.8)]]
        labels=reference_labels(observations,epoch('2026-02-02'))
        self.assertEqual(len(labels),1);self.assertEqual(labels[0]['exit_price'],1.1)
        self.assertEqual(labels[0]['quality'],'REFERENCE_DATE_ONLY')
        bars={0:[0,100,100,100,100,1],30*DAY:[30*DAY,100,110,100,110,1]}
        self.assertEqual(crypto_labels({'BTC-USD':bars},{},30*DAY),[])

class FeatureTests(unittest.TestCase):
    def test_future_or_partial_bars_cannot_change_existing_features(self):
        asof=epoch('2027-01-03')+3600;bars=history(asof);before=history_features(bars,asof)
        bars[int(asof//DAY)*DAY]=[int(asof//DAY)*DAY,1,1000,100,900,20]
        self.assertEqual(before,history_features(bars,asof))
        parsed=forward.parse_primary(list(bars.values()),asof)
        self.assertNotIn(int(asof//DAY)*DAY,parsed)

    def test_missing_day_and_stale_source_are_not_neutral_features(self):
        asof=epoch('2027-01-03')+3600;bars=history(asof)
        self.assertIsNone(history_features(bars,asof+3*DAY))
        del bars[sorted(bars)[10]]
        self.assertIsNone(history_features(bars,asof))

    def test_model_shape_and_finite_checks(self):
        self.assertEqual(predict(model(),[0.]*7)['predicted_class'],'up')
        bad=copy.deepcopy(model());bad['scale'][0]=0
        with self.assertRaises(ValueError):predict(bad,[0.]*7)
        with self.assertRaises(ValueError):predict(model(),[float('nan')]*7)

    def test_development_fold_purges_boundary_labels(self):
        start,end=epoch('2025-01-01'),epoch('2026-01-01')
        rows=[{'due':start,'asof':start-30*DAY},{'due':start-2*DAY,'asof':start-32*DAY},{'due':end,'asof':end-30*DAY}]
        train,validation=split(rows,start,end)
        self.assertEqual(train,[rows[1]]);self.assertEqual(validation,[])

class ForwardTests(unittest.TestCase):
    def test_write_once_and_integrity_check(self):
        with tempfile.TemporaryDirectory() as name:
            path=Path(name)/'record.json'
            self.assertTrue(forward.write_once(path,{'score':0}));self.assertFalse(forward.write_once(path,{'score':99}))
            self.assertEqual(forward.read_record(path),{'score':0})
            value=json.loads(path.read_text());value['score']=99;path.write_text(json.dumps(value))
            with self.assertRaises(ValueError):forward.read_record(path)

    def test_future_inputs_and_missed_forecast_days_cannot_be_backfilled(self):
        asof=epoch('2027-01-03')+3600
        plan={'decision_start':'2027-01-03','decision_end_exclusive':'2027-04-03','stablecoin_controls':[],'id':'QA'}
        bundle={'captured_at':asof-1,'primary':{str(k):v for k,v in history(asof).items()},'secondary':{},'sources':{}}
        with tempfile.TemporaryDirectory() as name:
            root=Path(name);lock={'files':{'model.json':'fixed','plan.json':'fixed-plan'}}
            self.assertTrue(forward.record_forecast(root,'BTC-USD',bundle,model(),plan,lock,asof))
            self.assertFalse(forward.record_forecast(root,'BTC-USD',bundle,model(),plan,lock,asof+1))
            with self.assertRaises(ValueError):forward.record_forecast(root,'BTC-USD',bundle,model(),plan,lock,asof+DAY)
            bundle['captured_at']=asof+1
            with self.assertRaises(ValueError):forward.record_forecast(root,'ETH-USD',bundle,model(),plan,lock,asof)

    def test_report_refuses_to_read_future_test_labels_early(self):
        plan={'metrics_release_after':'2027-05-04'}
        with tempfile.TemporaryDirectory() as name:
            root=Path(name);(root/'withheld-labels').mkdir();(root/'withheld-labels/bad.json').write_text('not json')
            report=forward.final_report(root,plan,model(),epoch('2027-02-01'))
            self.assertTrue(report['withheld']);self.assertIsNone(report['accuracy'])

    def test_outcomes_are_not_settled_before_maturity(self):
        with tempfile.TemporaryDirectory() as name:
            root=Path(name);forecast={'due_at':100,'product':'BTC-USD'}
            forward.settle(root,[forecast],{},99)
            self.assertFalse((root/'withheld-labels').exists())

    def test_final_metrics_keep_missing_labels_and_disputed_outcomes_visible(self):
        plan={'decision_start':'2027-01-03','decision_end_exclusive':'2027-04-03','metrics_release_after':'2027-05-04','products':['BTC-USD'],'stablecoin_controls':[],'id':'QA','host_limit':'local'}
        with tempfile.TemporaryDirectory() as name:
            root=Path(name);(root/'lock.json').write_text(json.dumps({'files':{'model.json':'m','plan.json':'p'}}))
            shared={'product':'BTC-USD','model_sha256':'m','protocol_sha256':'p','due_at':epoch('2027-02-02')}
            forward.write_once(root/'forecasts/2027-01-03/BTC-USD.json',{**shared,'recorded_at':epoch('2027-01-03'),'predicted_class':'up'})
            forward.write_once(root/'forecasts/2027-01-04/BTC-USD.json',{**shared,'recorded_at':epoch('2027-01-04'),'predicted_class':'up'})
            forward.write_once(root/'withheld-labels/one.json',{**shared,'recorded_at':epoch('2027-01-03'),'class':'down','quality':'DISPUTED'})
            result=forward.final_report(root,plan,model(),epoch('2027-05-05'))
            self.assertEqual(result['primary_label_coverage'],.5);self.assertEqual(result['unresolved_directional_labels'],1)
            self.assertEqual(result['primary_valid']['macro_asset_accuracy'],0)
            self.assertEqual(result['disputed_labels'],1);self.assertIsNone(result['corroborated_only']['macro_asset_accuracy'])
            self.assertFalse(result['production_promotion'])
            forward.write_once(root/'withheld-labels/wrong.json',{**shared,'model_sha256':'other','recorded_at':epoch('2027-01-04'),'class':'up','quality':'CORROBORATED'})
            with self.assertRaises(ValueError):forward.final_report(root,plan,model(),epoch('2027-05-05'))

    def test_prestart_run_makes_no_source_requests(self):
        plan={'decision_start':'2030-01-03','decision_end_exclusive':'2030-04-03','metrics_release_after':'2030-05-04','products':['BTC-USD'],'id':'QA','host_limit':'local only'}
        with tempfile.TemporaryDirectory() as name,patch.object(forward,'locked',return_value=(plan,model(),{})),patch.object(forward,'fetch_bundle',side_effect=AssertionError('network must not start')):
            result=forward.run(Path(name))
            self.assertEqual(result['phase'],'BEFORE_TEST_START');self.assertEqual(result['captured_forecasts'],0);self.assertIsNone(result['accuracy'])

    @unittest.skipUnless(importlib.util.find_spec('sklearn') is not None,'Optional installed-only training parity check')
    def test_exported_forest_and_inference_agree(self):
        from train_forward import fit
        rows=[{'features':[float(i%9),float(i%4),0.,0.,0.,0.,0.],'class':['down','flat','up'][i%3]} for i in range(180)]
        scaler,classifier=fit(rows,1,False,3)
        artifact={'features':FEATURE_NAMES,'classes':['down','flat','up'],'mean':scaler.mean_.tolist(),'scale':scaler.scale_.tolist(),'model_kind':'forest',
                  'trees':[{'left':t.tree_.children_left.tolist(),'right':t.tree_.children_right.tolist(),'feature':t.tree_.feature.tolist(),'threshold':t.tree_.threshold.tolist(),'value':[v[0].tolist() for v in t.tree_.value]} for t in classifier.estimators_]}
        expected=classifier.predict(scaler.transform([row['features'] for row in rows]))
        self.assertEqual([predict(artifact,row['features'])['predicted_class'] for row in rows],list(expected))

if __name__=='__main__':unittest.main()
