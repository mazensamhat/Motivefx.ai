import hashlib
import json
import tempfile
import unittest
from pathlib import Path
from research import DAY, build_samples, epoch, load_candles, purged_split, select_candidate

PLAN = {'development_start': '2020-01-01', 'download_end_exclusive': '2020-05-01',
        'validation_start': '2020-02-01', 'test_start': '2020-03-01',
        'horizon_days': 30, 'sample_stride_days': 30, 'flat_return_threshold_pct': 1,
        'candidates': ['momentum_20', 'momentum_60', 'trend_50_200'], 'baselines': ['always_up', 'always_flat', 'always_down']}

def bars():
    start, end = epoch('2019-01-01'), epoch('2020-05-01')
    return {at: [at, 90., 110., 100., 100., 2.] for at in range(start, end, DAY)}

class ResearchTests(unittest.TestCase):
    def test_future_price_cannot_change_features(self):
        history = bars()
        original, _ = build_samples({'BTC-USD': history}, PLAN)
        first = original[0]
        outcome_at = first['available_at'] + 29*DAY
        history[outcome_at] = [outcome_at, 90, 200, 100, 180, 2]
        revised, _ = build_samples({'BTC-USD': history}, PLAN)
        self.assertEqual(first['predictions'], revised[0]['predictions'])
        self.assertNotEqual(first['actual'], revised[0]['actual'])

    def test_gap_is_excluded_not_forward_filled(self):
        history = bars()
        del history[epoch('2019-12-31')]
        rows, missing = build_samples({'BTC-USD': history}, PLAN)
        self.assertFalse(any(row['available_at'] == epoch('2020-01-01') for row in rows))
        self.assertGreater(missing['BTC-USD'], 0)

    def test_outcomes_maturing_at_boundary_are_purged(self):
        rows = [dict(available_at=epoch('2020-01-01'), label_available_at=epoch('2020-02-01')),
                dict(available_at=epoch('2020-01-01'), label_available_at=epoch('2020-01-31'))]
        self.assertEqual(len(purged_split(rows, PLAN)['development']), 1)

    def test_validation_alone_selects_candidate(self):
        rows = [dict(product='BTC-USD', actual='down', predictions={'a': 'up', 'b': 'down'})]
        self.assertEqual(select_candidate(rows, ['a', 'b']), 'b')
        with self.assertRaises(ValueError):
            select_candidate([], ['a'])

    def test_corruption_and_bad_rows_fail_closed(self):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder)/'candles.json'
            raw = json.dumps([[epoch('2020-01-01'), 90, 110, 100, 100, 0],
                              [epoch('2020-01-02'), 90, 110, 100, 100, 2]]).encode()
            path.write_bytes(raw)
            request = {'product': 'BTC-USD', 'file': path.name, 'sha256': hashlib.sha256(raw).hexdigest(),
                       'start': '2020-01-01', 'end': '2020-02-01'}
            result, checks = load_candles(Path(folder), {'requests': [request]})
            self.assertEqual(len(result['BTC-USD']), 1)
            self.assertEqual(checks['invalid_or_no_trade_rows'], 1)
            path.write_bytes(raw+b' ')
            with self.assertRaises(ValueError):
                load_candles(Path(folder), {'requests': [request]})

if __name__ == '__main__':
    unittest.main()
