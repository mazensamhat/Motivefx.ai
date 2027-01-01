"""Internal, price-only counterfactual experiment. Never writes production scores."""
import hashlib
import json
import math
import random
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent
DAY = 86400
STABLE = {'USDT-USD', 'USDC-USD'}

def epoch(date):
    return int(datetime.fromisoformat(date).replace(tzinfo=timezone.utc).timestamp())

def load_candles(folder, manifest):
    result, diagnostics = {}, Counter()
    for request in manifest['requests']:
        if request.get('error'):
            diagnostics['failed_requests'] += 1
            continue
        raw = (folder / request['file']).read_bytes()
        if hashlib.sha256(raw).hexdigest() != request['sha256']:
            raise ValueError('Historical source checksum mismatch')
        candles = result.setdefault(request['product'], {})
        start, end = epoch(request['start']), epoch(request['end'])
        for row in json.loads(raw):
            if not isinstance(row, list) or len(row) != 6 or any(isinstance(v, bool) or not isinstance(v, (int, float)) or not math.isfinite(v) for v in row):
                diagnostics['invalid_rows'] += 1
                continue
            at, low, high, opened, close, volume = row
            if int(at) != at or at % DAY or min(low, high, opened, close) <= 0 or not low <= min(opened, close) <= max(opened, close) <= high or volume <= 0:
                diagnostics['invalid_or_no_trade_rows'] += 1
                continue
            if not start <= at < end:
                diagnostics['out_of_window_rows'] += 1
                continue
            if at in candles and candles[at] != row:
                raise ValueError('Conflicting historical revisions across request boundaries')
            candles[at] = row
    return result, dict(diagnostics)

def sign(value, threshold=1):
    return 'up' if value >= threshold else 'down' if value <= -threshold else 'flat'

def classify_candidate(name, history):
    close = history[-1]
    if name.startswith('momentum_'):
        lookback = int(name.split('_')[1])
        return sign(100 * (close / history[-1-lookback] - 1))
    if name == 'trend_50_200':
        short, long = sum(history[-50:])/50, sum(history[-200:])/200
        return sign(100 * (short/long - 1))
    if name.startswith('always_'):
        return name.removeprefix('always_')
    raise ValueError('Unregistered candidate')

def build_samples(candles, plan):
    samples, gaps = [], Counter()
    start, end = epoch(plan['development_start']), epoch(plan['download_end_exclusive'])
    horizon = plan['horizon_days']
    # Signal is computed at availability of the last completed daily bar.
    # Use exactly 201 consecutive bars; no filling or future bars in features.
    for product, bars in sorted(candles.items()):
        for available in range(start, end, plan['sample_stride_days']*DAY):
            last = available-DAY
            needed = [last-i*DAY for i in range(200, -1, -1)]
            outcome_at = last+horizon*DAY
            if outcome_at+DAY >= end:
                continue
            if any(at not in bars for at in needed) or outcome_at not in bars:
                gaps[product] += 1
                continue
            history = [bars[at][4] for at in needed]
            change = 100 * (bars[outcome_at][4]/history[-1]-1)
            samples.append({'product': product, 'available_at': available, 'label_available_at': outcome_at+DAY,
                            'actual': sign(change, plan['flat_return_threshold_pct']),
                            'return_pct': change,
                            'predictions': {name: classify_candidate(name, history) for name in plan['candidates']+plan['baselines']}})
    return samples, dict(gaps)

def metrics(samples, name):
    by_asset = {}
    for asset in sorted({r['product'] for r in samples}):
        rows = [r for r in samples if r['product'] == asset]
        correct = sum(r['predictions'][name] == r['actual'] for r in rows)
        by_asset[asset] = {'n': len(rows), 'correct': correct, 'accuracy_pct': 100*correct/len(rows),
                         'actual_classes': dict(Counter(r['actual'] for r in rows)),
                         'predicted_classes': dict(Counter(r['predictions'][name] for r in rows))}
    return {'n': len(samples), 'macro_asset_accuracy_pct': sum(r['accuracy_pct'] for r in by_asset.values())/len(by_asset) if by_asset else None,
            'by_asset': by_asset}

def purged_split(samples, plan):
    validation, test = epoch(plan['validation_start']), epoch(plan['test_start'])
    return {
        'development': [r for r in samples if r['available_at'] < validation and r['label_available_at'] < validation],
        'validation': [r for r in samples if validation <= r['available_at'] < test and r['label_available_at'] < test],
        'test': [r for r in samples if r['available_at'] >= test],
    }

def select_candidate(validation, candidates):
    scored = [(metrics(validation, name)['macro_asset_accuracy_pct'], name) for name in candidates]
    if not scored or any(score is None for score, _ in scored):
        raise ValueError('Insufficient validation coverage')
    return sorted(scored, key=lambda item: (-item[0], item[1]))[0][1]

def paired_date_block_interval(samples, candidate, baseline):
    # Resample whole shared decision dates, preserving contemporaneous asset dependence.
    dates = sorted({r['available_at'] for r in samples})
    if len(dates) < 10:
        return None
    grouped = {date: [r for r in samples if r['available_at'] == date] for date in dates}
    rng, deltas = random.Random(14012027), []
    for _ in range(1000):
        sampled = [row for date in rng.choices(dates, k=len(dates)) for row in grouped[date]]
        deltas.append(metrics(sampled, candidate)['macro_asset_accuracy_pct']-metrics(sampled, baseline)['macro_asset_accuracy_pct'])
    deltas.sort()
    return {'low_pp': deltas[25], 'high_pp': deltas[974], 'method': '95% paired date-block bootstrap, 1000 replicates; residual regime dependence remains'}

def run():
    plan_bytes = (ROOT / 'experiment-plan.json').read_bytes()
    plan = json.loads(plan_bytes)
    manifest = json.loads((ROOT / 'internal-history/manifest.json').read_text())
    if manifest['plan_sha256'] != hashlib.sha256(plan_bytes).hexdigest():
        raise ValueError('Experiment plan changed after collection')
    candles, source_checks = load_candles(ROOT / 'internal-history', manifest)
    samples, gaps = build_samples(candles, plan)
    directional = [row for row in samples if row['product'] not in STABLE]
    split = purged_split(directional, plan)
    candidate = select_candidate(split['validation'], plan['candidates'])
    test = split['test']
    candidate_test = metrics(test, candidate)
    baseline_tests = {name: metrics(test, name) for name in plan['baselines']}
    best_baseline = sorted(baseline_tests, key=lambda name: (-baseline_tests[name]['macro_asset_accuracy_pct'], name))[0]
    interval = paired_date_block_interval(test, candidate, best_baseline)
    result = {
        'experiment': plan['version'], 'plan_sha256': manifest['plan_sha256'],
        'source_checks': source_checks, 'raw_completed_days_by_product': {key: len(value) for key, value in candles.items()},
        'excluded_missing_history_windows': gaps,
        'development': {name: metrics(split['development'], name) for name in plan['candidates']+plan['baselines']},
        'validation': {name: metrics(split['validation'], name) for name in plan['candidates']+plan['baselines']},
        'selected_candidate': candidate, 'test': candidate_test, 'test_baselines': baseline_tests,
        'paired_test_interval_vs_best_fixed_baseline': interval,
        'stablecoin_test_separate': metrics(purged_split([r for r in samples if r['product'] in STABLE], plan)['test'], candidate),
        'gain_supported': bool(interval and interval['low_pp'] > 0 and candidate_test['macro_asset_accuracy_pct'] > baseline_tests[best_baseline]['macro_asset_accuracy_pct'] and sum(candidate_test['by_asset'][a]['accuracy_pct'] > baseline_tests[best_baseline]['by_asset'][a]['accuracy_pct'] for a in candidate_test['by_asset']) > len(candidate_test['by_asset'])/2),
        'production_promoted': False,
        'limitations': plan['limitations'] + ['Test examined once; further tuning needs a new untouched test period', 'Research-only source; no customer distribution rights established', 'Results are not original Motive Signal or recalculated historical score accuracy'],
    }
    (ROOT / 'internal-research-results.json').write_text(json.dumps(result, indent=2)+'\n', encoding='utf-8')
    print(json.dumps({key: result[key] for key in ['raw_completed_days_by_product', 'selected_candidate', 'gain_supported', 'paired_test_interval_vs_best_fixed_baseline']}))
    print('Test macro accuracy:', candidate_test['macro_asset_accuracy_pct'], 'n:', candidate_test['n'])
    print('Baselines:', {name: value['macro_asset_accuracy_pct'] for name, value in baseline_tests.items()})

if __name__ == '__main__':
    run()
