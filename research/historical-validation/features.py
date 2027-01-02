"""Shared causal feature/prediction path for development and future capture."""
import math
import struct
from research import DAY

FEATURE_NAMES=['log_return_1','log_return_5','log_return_20','log_return_60','trend_20_200','volatility_20','relative_volume_20']
CLASSES=['down','flat','up']

def history_features(bars, asof, max_age=DAY):
    eligible=sorted(at for at in bars if at+DAY<=asof)
    if len(eligible)<201:
        return None
    dates=eligible[-201:]
    if asof-(dates[-1]+DAY)>max_age or any(b-a!=DAY for a,b in zip(dates,dates[1:])):
        return None
    rows=[bars[at] for at in dates]
    if any(len(row)!=6 or any(isinstance(v,bool) or not isinstance(v,(int,float)) or not math.isfinite(v) for v in row) or min(row[1:])<=0 for row in rows):
        return None
    closes=[row[4] for row in rows]
    daily=[math.log(b/a) for a,b in zip(closes[-21:],closes[-20:])]
    mean=sum(daily)/20
    values=[math.log(closes[-1]/closes[-1-n]) for n in [1,5,20,60]]
    values.extend([math.log((sum(closes[-20:])/20)/(sum(closes[-200:])/200)),
                   math.sqrt(sum((value-mean)**2 for value in daily)/20),
                   math.log(rows[-1][5]/(sum(row[5] for row in rows[-20:])/20))])
    if not all(math.isfinite(value) for value in values):
        return None
    return {'values':values,'entry_bar_at':dates[-1],'entry_available_at':dates[-1]+DAY,'entry_price':closes[-1]}

def predict(model, values):
    if model.get('features')!=FEATURE_NAMES or model.get('classes')!=CLASSES or len(values)!=len(FEATURE_NAMES):
        raise ValueError('Incompatible frozen model')
    mean,scale=model['mean'],model['scale']
    if len(mean)!=7 or len(scale)!=7:
        raise ValueError('Malformed frozen dimensions')
    numbers=[*values,*mean,*scale]
    if any(isinstance(v,bool) or not isinstance(v,(int,float)) or not math.isfinite(v) for v in numbers) or any(v<=0 for v in scale):
        raise ValueError('Invalid frozen values')
    z=[(value-center)/spread for value,center,spread in zip(values,mean,scale)]
    if model.get('model_kind','logit')=='logit':
        weights,bias=model['coef'],model['intercept']
        if len(weights)!=3 or len(bias)!=3 or any(len(row)!=7 for row in weights):raise ValueError('Malformed frozen dimensions')
        logits=[sum(w*v for w,v in zip(row,z))+b for row,b in zip(weights,bias)]
        if not all(math.isfinite(value) for value in logits):raise ValueError('Invalid model output')
        maximum=max(logits);exp=[math.exp(value-maximum) for value in logits];total=sum(exp)
        outputs=[value/total for value in exp]
    elif model.get('model_kind')=='forest':
        trees=model.get('trees',[])
        if not 1<=len(trees)<=128:raise ValueError('Invalid forest size')
        z=[struct.unpack('f',struct.pack('f',value))[0] for value in z]
        outputs=[0.,0.,0.]
        for tree in trees:
            size=len(tree['left'])
            if not 1<=size<=1024 or any(len(tree[key])!=size for key in ['right','feature','threshold','value']):raise ValueError('Invalid tree dimensions')
            node=0
            for _ in range(size):
                if not isinstance(node,int) or isinstance(node,bool) or not 0<=node<size:raise ValueError('Invalid tree edge')
                if tree['left'][node]==-1:
                    values_at_leaf=tree['value'][node]
                    if len(values_at_leaf)!=3 or not all(isinstance(v,(float,int)) and math.isfinite(v) and v>=0 for v in values_at_leaf) or sum(values_at_leaf)<=0:raise ValueError('Invalid leaf')
                    outputs=[a+b/sum(values_at_leaf)/len(trees) for a,b in zip(outputs,values_at_leaf)]
                    break
                feature,threshold=tree['feature'][node],tree['threshold'][node]
                if not isinstance(feature,int) or not 0<=feature<7 or not math.isfinite(threshold):raise ValueError('Invalid split')
                node=tree['left'][node] if z[feature]<=threshold else tree['right'][node]
            else:raise ValueError('Cyclic tree')
    else:raise ValueError('Unknown model kind')
    return {'predicted_class':CLASSES[max(range(3),key=lambda index:outputs[index])],
            'research_score':round(50+50*(outputs[2]-outputs[0])),
            'output_status':'uncalibrated internal research; not Motive Signal or an outcome probability'}
