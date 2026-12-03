"""Optional Linux PDF text extraction; not a security sandbox or OCR engine."""
import hashlib
import os
import subprocess
import sys

MAX_PDF = 8 * 1024 * 1024
MAX_TEXT = 256 * 1024
MAX_PAGES = 16
BINARY = '/usr/bin/pdftotext'
# Set resource limits in the child, not via preexec_fn in a threaded API.
_RUNNER = """import os,resource
resource.setrlimit(resource.RLIMIT_AS,(384*1024*1024,384*1024*1024))
resource.setrlimit(resource.RLIMIT_CPU,(3,3))
resource.setrlimit(resource.RLIMIT_FSIZE,(262145,262145))
resource.setrlimit(resource.RLIMIT_CORE,(0,0))
os.execv('/usr/bin/pdftotext',['pdftotext','-f','1','-l','16','-enc','UTF-8','-layout','-','-'])
"""


def available():
    return sys.platform == 'linux' and hasattr(os, 'memfd_create') and os.path.isfile(BINARY) and os.access(BINARY, os.X_OK)


def extract_pdf_text(raw):
    if not isinstance(raw, bytes) or not 8 <= len(raw) <= MAX_PDF:
        raise ValueError('PDF_SIZE')
    if not raw.startswith(b'%PDF-'):
        raise ValueError('PDF_SIGNATURE')
    if not available():
        raise ValueError('PDF_EXTRACTOR_UNAVAILABLE')
    # Anonymous memory-backed output, with a child file-size ceiling. No temp path.
    fd = os.memfd_create('veto-pdf-output', os.MFD_CLOEXEC)
    try:
        try:
            result = subprocess.run([sys.executable, '-I', '-c', _RUNNER], input=raw,
                                    stdout=fd, stderr=subprocess.DEVNULL, timeout=5,
                                    env={'PATH': '/usr/bin:/bin', 'LANG': 'C.UTF-8', 'HOME': '/nonexistent'},
                                    cwd='/', close_fds=True, check=False)
        except (OSError, subprocess.TimeoutExpired):
            raise ValueError('PDF_EXTRACTION_FAILED') from None
        if result.returncode != 0 or os.fstat(fd).st_size > MAX_TEXT:
            raise ValueError('PDF_EXTRACTION_FAILED')
        os.lseek(fd, 0, os.SEEK_SET)
        with os.fdopen(os.dup(fd), 'rb') as output:
            extracted = output.read(MAX_TEXT + 1).decode('utf-8', errors='strict')
    except UnicodeError:
        raise ValueError('PDF_TEXT_ENCODING') from None
    finally:
        os.close(fd)
    pages = extracted.split('\f')
    if pages and pages[-1] == '':
        pages.pop()
    if len(pages) > MAX_PAGES:
        raise ValueError('PDF_PAGE_LIMIT')
    rows = []
    for number, text in enumerate(pages, 1):
        # Preserve empty pages so page numbers never drift. Text is untrusted.
        rows.append({'page': number, 'text': text,
                     'text_sha256': hashlib.sha256(text.encode('utf-8')).hexdigest()})
    return {'version': 'pdf-text-intelligence-v1', 'sha256': hashlib.sha256(raw).hexdigest(),
            'bytes': len(raw), 'source': 'USER_SUPPLIED', 'verification': 'UNVERIFIED_CONTENT',
            'state': 'EXTRACTED_UNVERIFIED' if any(p['text'].strip() for p in rows) else 'NO_EXTRACTABLE_TEXT',
            'pages': rows, 'page_limit': MAX_PAGES, 'complete_document': False,
            'archive_state': 'NOT_PERSISTED', 'ocr': False, 'facts': [], 'authorizes_trade': False}
