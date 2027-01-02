"""Price-reference labels, not settlements of proprietary research claims."""
import bisect
import math
from datetime import datetime, timezone
from research import DAY

LABEL_VERSION = 'USD_DAILY_RETURN_30D_V1'
KRAKEN_PAIRS = {
    'BTC-USD': ('XBTUSD', {'XXBTZUSD','XBTUSD'}),
    'ETH-USD': ('ETHUSD', {'XETHZUSD','ETHUSD'}),
    'SOL-USD': ('SOLUSD', {'SOLUSD'}),
    'XRP-USD': ('XRPUSD', {'XXRPZUSD','XRPUSD'}),
    'ADA-USD': ('ADAUSD', {'ADAUSD'}),
    'LTC-USD': ('LTCUSD', {'XLTCZUSD','LTCUSD'}),
    'LINK-USD': ('LINKUSD', {'LINKUSD'}),
    'USDT-USD': ('USDTUSD', {'USDTZUSD','USDTUSD'}),
}

def positive(value):
    return isinstance(value,(float,int)) and not isinstance(value,bool) and math.isfinite(value) and value>0

def outcome(entry, exit_price):
    if not positive(entry) or not positive(exit_price):
        return None
    change=(exit_price/entry-1)*100
    return {'return_pct':change,'class':'up' if change>=1 else 'down' if change<=-1 else 'flat'}

def parse_kraken(raw, product, asof):
    if product not in KRAKEN_PAIRS or not isinstance(raw,dict) or raw.get('error'):
        raise ValueError('Unknown or failed secondary source')
    result=raw.get('result',{})
    keys=[key for key in result if key!='last']
    if len(keys)!=1 or keys[0] not in KRAKEN_PAIRS[product][1]:
        raise ValueError('Secondary venue identity mismatch')
    bars={}
    for row in result[keys[0]]:
        if not isinstance(row,list) or len(row)!=8 or any(isinstance(value,bool) for value in row):
            raise ValueError('Malformed secondary candle')
        try:
            at=int(row[0]); opened,high,low,close=map(float,row[1:5]);volume=float(row[6]);count=int(row[7])
        except (ValueError,TypeError,OverflowError):
            raise ValueError('Malformed secondary values')
        if at!=row[0] or at%DAY or at+DAY>asof:
            continue
        if not all(positive(v) for v in [opened,high,low,close,volume]) or count<=0:
            continue  # no-trade carried-forward prices are not observed trading bars
        if not low<=min(opened,close)<=max(opened,close)<=high:
            raise ValueError('Inconsistent secondary OHLC')
        bar=[at,low,high,opened,close,volume]
        if at in bars and bars[at]!=bar:
            raise ValueError('Conflicting secondary duplicate')
        bars[at]=bar
    return bars

def corroboration(entry, exit_price, other_entry, other_exit):
    primary,secondary=outcome(entry,exit_price),outcome(other_entry,other_exit)
    if primary is None:
        return 'UNAVAILABLE'
    if secondary is None:
        return 'PRIMARY_ONLY'
    close_enough=abs(other_entry/entry-1)<=.02 and abs(other_exit/exit_price-1)<=.02
    return 'CORROBORATED' if close_enough and primary['class']==secondary['class'] else 'DISPUTED'

def crypto_labels(candles, secondary, cutoff):
    rows=[]
    for product,bars in sorted(candles.items()):
        for at,bar in sorted(bars.items()):
            exit_at=at+30*DAY
            if exit_at+DAY>cutoff or exit_at not in bars:
                continue
            result=outcome(bar[4],bars[exit_at][4])
            if result is None:
                continue
            other=secondary.get(product,{})
            rows.append({'product':product,'market':'crypto','entry_bar_at':at,'entry_available_at':at+DAY,
                         'due_at':exit_at+DAY,'exit_bar_at':exit_at,'entry_price':bar[4],'exit_price':bars[exit_at][4],
                         **result,'quality':corroboration(bar[4],bars[exit_at][4],other.get(at,[None]*5)[4],other.get(exit_at,[None]*5)[4]),
                         'policy':LABEL_VERSION,'price_basis':'Coinbase USD completed daily-close proxy',
                         'availability':'retrospective retrieval; original vendor publication latency unverified'})
    return rows

def reference_labels(observations, cutoff):
    """ECB dates use conservative next-day availability, explicitly an assumption."""
    dated=[]
    for row in observations:
        if not positive(row['value']):
            raise ValueError('Invalid reference observation')
        at=int(datetime.fromisoformat(row['date']).replace(tzinfo=timezone.utc).timestamp())+DAY
        dated.append((at,row))
    dated.sort(key=lambda value:value[0])
    times=[at for at,_ in dated]
    if len(set(times))!=len(times):
        raise ValueError('Duplicate reference dates')
    labels=[]
    for at,row in dated:
        due=at+30*DAY
        if due>cutoff:
            continue
        index=bisect.bisect_right(times,due)-1
        if index<0 or due-times[index]>4*DAY or times[index]<=at:
            continue
        observed_at,exit_row=dated[index]
        result=outcome(row['value'],exit_row['value'])
        labels.append({'product':f"EUR/{row['quote']}",'market':'fx_reference','entry_available_at':at,'due_at':due,
                       'exit_available_at':observed_at,'entry_price':row['value'],'exit_price':exit_row['value'],**result,
                       'quality':'REFERENCE_DATE_ONLY','policy':LABEL_VERSION,'source_key':row['source_key'],
                       'availability':'next-day UTC availability assumption; original publication time/vintage unverified',
                       'price_basis':'ECB information-only reference rate; not an executable quote'})
    return labels
