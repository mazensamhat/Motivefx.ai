import unittest
from download_ecb import parse_reference_rows

HEADER='FREQ,CURRENCY,CURRENCY_DENOM,TIME_PERIOD,OBS_VALUE,OBS_STATUS\n'

class ReferenceRateTests(unittest.TestCase):
    def test_missing_and_nonfinal_are_excluded_not_zero(self):
        raw=(HEADER+'D,USD,EUR,2026-12-28,1.1,A\nD,USD,EUR,2026-12-29,,M\nD,USD,EUR,2026-12-30,1.2,E\n').encode()
        rows,missing=parse_reference_rows(raw,'USD')
        self.assertEqual(len(rows),1)
        self.assertEqual(missing,2)
        self.assertEqual(rows[0]['value'],1.1)
        self.assertEqual(rows[0]['source_key'],'D.USD.EUR.SP00.A')

    def test_wrong_quote_and_invalid_values_are_rejected(self):
        for currency,value in [('GBP','1.1'),('USD','0'),('USD','nan'),('USD','inf')]:
            with self.assertRaises(ValueError):
                parse_reference_rows((HEADER+f'D,{currency},EUR,2026-12-28,{value},A\n').encode(),'USD')

    def test_duplicate_and_out_of_window_dates_rejected(self):
        for data in ['D,USD,EUR,2026-12-28,1.1,A\nD,USD,EUR,2026-12-28,1.2,A\n', 'D,USD,EUR,2027-01-01,1.1,A\n']:
            with self.assertRaises(ValueError):
                parse_reference_rows((HEADER+data).encode(),'USD')

if __name__=='__main__': unittest.main()
