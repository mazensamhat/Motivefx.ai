"""Bounded free public-data collection for internal research. Never uses credentials."""
import hashlib
import json
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent
DATA = ROOT / 'internal-history'
MAX_BYTES = 2_000_000

def collect():
    plan_bytes = (ROOT / 'experiment-plan.json').read_bytes()
    plan = json.loads(plan_bytes)
    DATA.mkdir(exist_ok=True)
    manifest = {'plan_sha256': hashlib.sha256(plan_bytes).hexdigest(), 'source': plan['source'],
                'usage': 'Internal research only. No redistribution or customer-facing derived works.', 'requests': []}
    start = datetime.fromisoformat(plan['download_start']).replace(tzinfo=timezone.utc)
    end = datetime.fromisoformat(plan['download_end_exclusive']).replace(tzinfo=timezone.utc)
    for product in plan['products']:
        cursor = start
        count = 0
        while cursor < end:
            until = min(cursor + timedelta(days=299), end)
            filename = f'{product}_{cursor.date()}_{until.date()}.json'
            path = DATA / filename
            params = urllib.parse.urlencode({'granularity': 86400, 'start': cursor.isoformat(), 'end': until.isoformat()})
            url = f'https://api.exchange.coinbase.com/products/{product}/candles?{params}'
            record = {'product': product, 'start': cursor.isoformat(), 'end': until.isoformat(), 'url': url, 'file': filename}
            if path.exists():
                raw = path.read_bytes()
                record['cached'] = True
            else:
                try:
                    request = urllib.request.Request(url, headers={'User-Agent': 'MotiveFX-internal-research/1.0', 'Accept': 'application/json'})
                    with urllib.request.urlopen(request, timeout=15) as response:
                        raw = response.read(MAX_BYTES + 1)
                    if len(raw) > MAX_BYTES:
                        raise ValueError('Response too large')
                    parsed = json.loads(raw)
                    if not isinstance(parsed, list):
                        raise ValueError('Unexpected candle response')
                    path.write_bytes(raw)
                    record['fetched_at_utc'] = datetime.now(timezone.utc).isoformat()
                except (urllib.error.URLError, ValueError, TimeoutError) as error:
                    record['error'] = type(error).__name__
                    manifest['requests'].append(record)
                    cursor = until
                    time.sleep(1)
                    continue
                time.sleep(1)
            record['sha256'] = hashlib.sha256(raw).hexdigest()
            record['rows'] = len(json.loads(raw))
            count += record['rows']
            manifest['requests'].append(record)
            cursor = until
        (DATA / 'manifest.json').write_text(json.dumps(manifest, indent=2) + '\n', encoding='utf-8')
        print(f'{product}: {count} raw rows (boundary duplicates removed during validation)', flush=True)
    print('Finished bounded collection; original public snapshots unchanged.', flush=True)

if __name__ == '__main__':
    collect()
