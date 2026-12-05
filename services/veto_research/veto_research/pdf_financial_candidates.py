"""Conservative inline financial candidates from the internal PDF text extractor.
Not a general table reader. Never infer issuer, missing scale, currency or period.
"""
from datetime import date
from decimal import Decimal, localcontext
from hashlib import sha256
import re

from .pdf_intelligence import extract_pdf_text, MAX_PAGES, MAX_TEXT, MAX_PDF

_LABELS = {'Revenue': 'REVENUE', 'Net income': 'NET_INCOME',
           'Free cash flow': 'FREE_CASH_FLOW', 'Diluted EPS': 'DILUTED_EPS'}
_SCALES = {'units': 1, 'thousand': 1000, 'million': 1000000, 'billion': 1000000000, 'per share': 1}
_CURRENCIES = ('USD', 'EUR', 'GBP', 'JPY', 'CHF', 'CAD', 'AUD', 'CNY', 'AMD', 'GEL')
_NUMBER = r'-?(?:0|[1-9][0-9]{0,11}|[1-9][0-9]{0,2}(?:,[0-9]{3}){1,3})(?:\.[0-9]{1,8})?'
_ROW = re.compile(r'(Revenue|Net income|Free cash flow|Diluted EPS):[ \t]+(' + '|'.join(_CURRENCIES) +
                  r')[ \t]+(' + _NUMBER + r')[ \t]+(units|thousand|million|billion|per share);[ \t]+'
                  r'(year|quarter) ended[ \t]+([0-9]{4}-[0-9]{2}-[0-9]{2})', re.ASCII)
_HASH = re.compile(r'[a-f0-9]{64}')
MAX_CANDIDATES = 64


def _hash(text):
    return sha256(text.encode('utf-8')).hexdigest()


def project_candidates(receipt):
    """Internal receipt only. Hashes detect inconsistency, not document authenticity."""
    if (not isinstance(receipt, dict) or receipt.get('version') != 'pdf-text-intelligence-v1'
            or receipt.get('source') != 'USER_SUPPLIED' or receipt.get('verification') != 'UNVERIFIED_CONTENT'
            or receipt.get('archive_state') != 'NOT_PERSISTED' or receipt.get('complete_document') is not False
            or receipt.get('ocr') is not False or receipt.get('authorizes_trade') is not False
            or receipt.get('facts') != [] or receipt.get('page_limit') != MAX_PAGES
            or type(receipt.get('bytes')) is not int or not 8 <= receipt['bytes'] <= MAX_PDF
            or not isinstance(receipt.get('sha256'), str) or not _HASH.fullmatch(receipt['sha256'])):
        raise ValueError('PDF_RECEIPT')
    pages = receipt.get('pages')
    if not isinstance(pages, list) or len(pages) > MAX_PAGES:
        raise ValueError('PDF_PAGES')
    total = 0
    groups = {}
    count = 0
    for page_no, page in enumerate(pages, 1):
        if (not isinstance(page, dict) or type(page.get('page')) is not int or page['page'] != page_no
                or not isinstance(page.get('text'), str)):
            raise ValueError('PDF_PAGE')
        text = page['text']
        total += len(text.encode('utf-8'))
        if total > MAX_TEXT or page.get('text_sha256') != _hash(text):
            raise ValueError('PDF_PAGE_INTEGRITY')
        for line_no, line in enumerate(text.split('\n'), 1):
            if len(line) > 256:
                continue
            match = _ROW.fullmatch(line.strip(' \t\r'))
            if not match:
                continue
            label, currency, amount, scale, frequency, end = match.groups()
            if (label == 'Diluted EPS') != (scale == 'per share'):
                continue
            try:
                date.fromisoformat(end)
            except ValueError:
                continue
            count += 1
            if count > MAX_CANDIDATES:
                raise ValueError('PDF_CANDIDATE_LIMIT')
            with localcontext() as ctx:
                ctx.prec = 40
                value = Decimal(amount.replace(',', '')) * _SCALES[scale]
            metric = _LABELS[label]
            scope = (metric, frequency, end)
            record = {'metric': metric, 'currency': currency, 'value_decimal': format(value, 'f'),
                      'unit': currency + ('_PER_SHARE' if scale == 'per share' else ''),
                      'reported_scale': scale, 'period_kind': frequency.upper(), 'period_end': end,
                      'page': page_no, 'line': line_no, 'text_sha256': page['text_sha256'],
                      'excerpt': line, 'verification': 'UNVERIFIED_CONTENT'}
            groups.setdefault(scope, []).append((currency, value, record))
    candidates, ambiguous = [], []
    for scope, rows in groups.items():
        if len({(currency, value) for currency, value, _ in rows}) != 1:
            ambiguous.append({'metric': scope[0], 'period_kind': scope[1].upper(), 'period_end': scope[2],
                              'locations': [{'page': r['page'], 'line': r['line']} for _, _, r in rows]})
        else:
            candidates.extend(r for _, _, r in rows)
    candidates.sort(key=lambda r: (r['page'], r['line']))
    return {'version': 'pdf-financial-candidates-v1', 'sha256': receipt['sha256'],
            'state': 'CANDIDATES_UNVERIFIED' if candidates else 'NO_UNAMBIGUOUS_CANDIDATES',
            'source': 'USER_SUPPLIED', 'verification': 'UNVERIFIED_CONTENT', 'archive_state': 'NOT_PERSISTED',
            'pages_examined': len(pages), 'complete_document': False, 'instrument': None,
            'candidates': candidates, 'ambiguous_scopes': ambiguous, 'facts': [], 'forecast': None,
            'authorizes_trade': False}


def extract_pdf_candidates(raw):
    return project_candidates(extract_pdf_text(raw))
