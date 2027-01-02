"""Copy a reviewed model and its inference code into a new locked local run."""
import argparse
import hashlib
import json
from pathlib import Path
import time
from research import epoch

FILES=['forward.py','features.py','labels.py','research.py']

def freeze(model_path,root):
    source=Path(__file__).resolve().parent
    protocol=json.loads((source/'forward_protocol.json').read_bytes())
    now=time.time()
    if now>=epoch(protocol['decision_start']):raise ValueError('Protocol start is no longer in the future; register a new future test')
    if root.exists():raise FileExistsError('A frozen run is never overwritten')
    model=json.loads(model_path.read_bytes())
    if model['historical_labels_cutoff']>'2027-01-01T00:00:00Z':raise ValueError('Unexpected development cutoff')
    root.mkdir(parents=True)
    (root/'model.json').write_bytes(model_path.read_bytes())
    protocol['frozen_at_utc']=now
    (root/'plan.json').write_text(json.dumps(protocol,indent=2)+'\n',encoding='utf-8')
    for name in FILES:(root/name).write_bytes((source/name).read_bytes())
    files={name:hashlib.sha256((root/name).read_bytes()).hexdigest() for name in FILES+['model.json','plan.json']}
    lock={'frozen_at':now,'files':files,'purpose':'Internal forward research only; no current customer score change'}
    (root/'lock.json').write_text(json.dumps(lock,indent=2)+'\n',encoding='utf-8')
    print(json.dumps({'root':str(root),'protocol':protocol['id'],'decision_start':protocol['decision_start'],'model_sha256':files['model.json']}))

if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('--model',type=Path,required=True);parser.add_argument('--root',type=Path,required=True)
    args=parser.parse_args();freeze(args.model,args.root)
