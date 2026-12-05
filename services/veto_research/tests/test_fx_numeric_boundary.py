import unittest
from decimal import Decimal, localcontext, ROUND_UP
from veto_research.fx_conversion import ConversionRequest, project, request


def macro(rate='1.25'):
    return {'state': 'OBSERVED', 'context_basis': 'REQUEST_SNAPSHOT',
            'facts': {'ecb_fx': {'values': {'usd_per_eur': rate},
                                 'observation_period': '2026-12-04', 'evidence_id': 'a'*64}}}


class FXNumericBoundaryTests(unittest.TestCase):
    def test_direction_and_exact_cents(self):
        for question, expected in [('Convert 100 EUR to USD', '125.00'),
                                   ('Convert 100 USD to EUR', '80.00'),
                                   ('Переведи 1 250,50 EUR в USD', '1563.12')]:
            with self.subTest(question=question):
                result = project(macro(), request(question))['fx_conversion']
                self.assertEqual(result['converted_amount'], expected)
                self.assertEqual(result['evidence_id'], 'a'*64)

    def test_half_even_independent_of_decimal_context(self):
        with localcontext() as ctx:
            ctx.prec = 2
            ctx.rounding = ROUND_UP
            for amount, expected in [('0.01', '0.00'), ('0.03', '0.02'), ('-0.03', '-0.02')]:
                result = project(macro('0.5'), request(f'Convert {amount} EUR to USD'))['fx_conversion']
                self.assertEqual(result['converted_amount'], expected)
            self.assertEqual(project(macro('2'), request('Convert 0.03 USD to EUR'))['fx_conversion']['converted_amount'], '0.02')

    def test_bad_rates_fail_closed(self):
        for rate in ('0', '-1', 'NaN', 'Infinity', '0.0000001', '1000001', '1e-100', True, 1.25, 'bad', '1_000', '1.'+'0'*65):
            with self.subTest(rate=rate), self.assertRaises(ValueError):
                project(macro(rate), request('Convert 100 EUR to USD'))

    def test_invalid_requests_cannot_produce_amount(self):
        for conversion in (ConversionRequest(Decimal('1'), 'GBP', 'USD'),
                           ConversionRequest(Decimal('1'), 'EUR', 'EUR'),
                           ConversionRequest(Decimal('1.001'), 'EUR', 'USD'),
                           ConversionRequest(Decimal('1000000000000'), 'EUR', 'USD'),
                           ConversionRequest(Decimal('1'), 'EUR', 'USD', 'INVALID_REQUEST'),
                           ConversionRequest(1.25, 'EUR', 'USD')):
            with self.subTest(conversion=conversion), self.assertRaises(ValueError):
                project(macro(), conversion)

    def test_supported_rate_and_amount_boundaries(self):
        for rate, expected in [('1E-6', '0.00'), ('1000000', '1000000.00')]:
            self.assertEqual(project(macro(rate), request('Convert 1 EUR to USD'))['fx_conversion']['converted_amount'], expected)
        self.assertEqual(project(macro('1'), request('Convert 999999999999.99 EUR to USD'))['fx_conversion']['converted_amount'], '999999999999.99')
        self.assertEqual(project(macro('1'), request('Convert -0 EUR to USD'))['fx_conversion']['converted_amount'], '0.00')
