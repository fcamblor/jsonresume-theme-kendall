#!/usr/bin/env python3
"""Compare the online resume (fcamblor.github.io) with the locally generated artifacts.

Produces, in .context/tmp/cmp/:
  index.html               entry point linking every report
  resume-diff.html         text diff of resume.html
  pdf-full-diff.html       text diff of resume.pdf
  pdf-condensed-diff.html  text diff of resume-condensed.pdf
  pdf-visual-diff.html     PDF pages side by side, changed zones boxed
Needs pdftotext / pdftoppm (poppler). Run from anywhere: paths are resolved from the repo root.
"""
import difflib, html, os, re, shutil, subprocess, sys, urllib.request
from html.parser import HTMLParser

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, '.context', 'tmp', 'cmp')
BASE_URL = 'https://fcamblor.github.io/'
ARTIFACTS = ['resume.html', 'resume.pdf', 'resume-condensed.pdf']
DPI = 80

CSS = '''
body{font:14px/1.45 system-ui,sans-serif;margin:0;color:#1d2b2a;background:#f6f7f5}
header{position:sticky;top:0;z-index:5;background:#1f4d45;color:#fff;padding:14px 24px}
header h1{margin:0;font-size:18px} header p{margin:4px 0 0;opacity:.85} header a{color:#cdeedd}
table{width:100%;border-collapse:collapse;table-layout:fixed}
th{position:sticky;top:66px;background:#e6ece9;text-align:left;padding:8px 14px;font-size:12px;text-transform:uppercase;letter-spacing:.05em}
td{vertical-align:top;padding:5px 14px;border-bottom:1px solid #e4e7e4;overflow-wrap:anywhere}
tr.ctx td{color:#8a9592;font-size:12.5px}
tr.chg td{background:#fff}
tr.chg td:first-child{border-left:4px solid #c0533f} tr.chg td:last-child{border-left:4px solid #2f8f6b}
tr.gap td{text-align:center;color:#a5aeab;font-size:11.5px;padding:2px}
del{background:#f8d7cf;color:#7a2414;text-decoration:line-through;border-radius:3px;padding:0 2px}
ins{background:#cdeedd;color:#0f5a3b;text-decoration:none;border-radius:3px;padding:0 2px}
h2{margin:28px 24px 8px;font-size:16px}
.page{display:grid;grid-template-columns:1fr 1fr;gap:16px;padding:6px 24px 18px}
figure{margin:0;background:#fff;padding:8px;border-radius:6px;box-shadow:0 1px 3px #0002}
figcaption{font-size:12px;color:#55625f;margin-bottom:6px;text-transform:uppercase;letter-spacing:.05em}
figcaption b{color:#1d2b2a}
.sheet{position:relative} .sheet img{width:100%;display:block}
.zone{position:absolute;border:2px solid;border-radius:3px}
.del .zone{border-color:#d0442c;background:#d0442c1f}
.ins .zone{border-color:#1f9a6a;background:#1f9a6a1f}
ul{padding:0 24px 0 44px} li{margin:6px 0}
'''


def page(title, sub, body):
    return (f'<!doctype html><meta charset=utf-8><title>{html.escape(title)}</title><style>{CSS}</style>'
            f'<header><h1>{html.escape(title)}</h1><p>{sub}</p></header>{body}')


# ---------- text extraction ----------

class _HtmlText(HTMLParser):
    BLOCK = {'p', 'li', 'h1', 'h2', 'h3', 'h4', 'div', 'section', 'article', 'dt', 'dd', 'tr', 'header', 'footer', 'summary'}

    def __init__(self):
        super().__init__(); self.out = []; self.cur = ''; self.skip = 0

    def handle_starttag(self, t, a):
        if t in ('script', 'style', 'svg'): self.skip += 1
        if t in self.BLOCK: self.flush()

    def handle_endtag(self, t):
        if t in ('script', 'style', 'svg'): self.skip -= 1
        if t in self.BLOCK: self.flush()

    def handle_data(self, d):
        if not self.skip: self.cur += d

    def flush(self):
        x = re.sub(r'\s+', ' ', self.cur).strip()
        if x: self.out.append(x)
        self.cur = ''


def text_lines(path):
    if path.endswith('.pdf'):
        txt = subprocess.run(['pdftotext', path, '-'], capture_output=True, text=True, check=True).stdout
        out = []
        for para in re.split(r'\n\s*\n|\f', txt):
            x = re.sub(r'\s+', ' ', para).strip()
            if x and not re.fullmatch(r'\d+ ?/ ?\d+', x): out.append(x)
        return out
    p = _HtmlText(); p.feed(open(path, encoding='utf-8').read()); p.flush()
    return p.out


def _word_diff(x, y):
    xs, ys = x.split(' '), y.split(' ')
    L, R = [], []
    for op, i1, i2, j1, j2 in difflib.SequenceMatcher(None, xs, ys, autojunk=False).get_opcodes():
        l, r = html.escape(' '.join(xs[i1:i2])), html.escape(' '.join(ys[j1:j2]))
        if op == 'equal': L.append(l); R.append(r)
        else:
            if l: L.append(f'<del>{l}</del>')
            if r: R.append(f'<ins>{r}</ins>')
    return ' '.join(L), ' '.join(R)


def text_report(ref, new, title):
    a, b = text_lines(ref), text_lines(new)
    rows, n = [], 0
    for op, i1, i2, j1, j2 in difflib.SequenceMatcher(None, a, b, autojunk=False).get_opcodes():
        if op == 'equal':
            k = i2 - i1
            ctx = lambda i, j: f'<tr class=ctx><td>{html.escape(a[i])}</td><td>{html.escape(b[j])}</td></tr>'
            if k > 2:
                rows += [ctx(i1, j1), f'<tr class=gap><td colspan=2>{k - 2} identical lines</td></tr>', ctx(i2 - 1, j2 - 1)]
            else:
                rows += [ctx(i1 + i, j1 + i) for i in range(k)]
            continue
        n += 1
        A, B = a[i1:i2], b[j1:j2]
        for i in range(max(len(A), len(B))):
            if i < len(A) and i < len(B): l, r = _word_diff(A[i], B[i])
            else:
                l = f'<del>{html.escape(A[i])}</del>' if i < len(A) else ''
                r = f'<ins>{html.escape(B[i])}</ins>' if i < len(B) else ''
            rows.append(f'<tr class=chg><td>{l}</td><td>{r}</td></tr>')
    sub = f'{n} changed zones. Red = removed, green = added. Visible text only. <a href="index.html">All reports</a>'
    body = f'<table><tr><th>Online (fcamblor.github.io)</th><th>Local</th></tr>{"".join(rows)}</table>'
    return page(f'{title}: online vs local', sub, body), n


# ---------- PDF visual diff ----------

WORD_RE = re.compile(r'<word xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="([\d.]+)">(.*?)</word>')
PAGE_RE = re.compile(r'<page width="([\d.]+)" height="([\d.]+)">(.*?)</page>', re.S)


def pdf_words(path):
    """[(page_index, text, (x0, y0, x1, y1))], [(width, height)] in PDF points."""
    xml = subprocess.run(['pdftotext', '-bbox', path, '-'], capture_output=True, text=True, check=True).stdout
    words, sizes = [], []
    for p, m in enumerate(PAGE_RE.finditer(xml)):
        sizes.append((float(m.group(1)), float(m.group(2))))
        for w in WORD_RE.finditer(m.group(3)):
            words.append((p, html.unescape(w.group(5)), tuple(float(w.group(i)) for i in range(1, 5))))
    return words, sizes


def _merge_zones(boxes):
    """Group changed words of a page into rectangles: same line first, then nearby lines."""
    boxes = sorted(boxes, key=lambda b: (round(b[1]), b[0]))
    zones = []
    for b in boxes:
        for z in zones:
            same_line = abs(z[1] - b[1]) < 3 and b[0] - z[2] < 40
            next_line = 0 <= b[1] - z[3] < 6 and b[0] < z[2] + 20 and b[2] > z[0] - 20
            if same_line or next_line:
                z[0], z[1], z[2], z[3] = min(z[0], b[0]), min(z[1], b[1]), max(z[2], b[2]), max(z[3], b[3])
                break
        else:
            zones.append(list(b))
    return zones


def changed_zones(ref, new):
    a, sa = pdf_words(ref)
    b, sb = pdf_words(new)
    gone = {p: [] for p in range(len(sa))}
    added = {p: [] for p in range(len(sb))}
    sm = difflib.SequenceMatcher(None, [w[1] for w in a], [w[1] for w in b], autojunk=False)
    for op, i1, i2, j1, j2 in sm.get_opcodes():
        if op == 'equal': continue
        for p, _, box in a[i1:i2]: gone[p].append(box)
        for p, _, box in b[j1:j2]: added[p].append(box)
    pad = 2
    norm = lambda zs, size: [((z[0] - pad) / size[0] * 100, (z[1] - pad) / size[1] * 100,
                              (z[2] - z[0] + 2 * pad) / size[0] * 100, (z[3] - z[1] + 2 * pad) / size[1] * 100)
                             for z in _merge_zones(zs)]
    return ({p: norm(v, sa[p]) for p, v in gone.items()}, {p: norm(v, sb[p]) for p, v in added.items()},
            len(sa), len(sb))


def sheet(img, zones, cls):
    divs = ''.join(f'<div class=zone style="left:{x:.2f}%;top:{y:.2f}%;width:{w:.2f}%;height:{h:.2f}%"></div>'
                   for x, y, w, h in zones)
    return f'<div class="sheet {cls}"><img src="{img}" loading=lazy>{divs}</div>'


def visual_report(pairs):
    img_dir = os.path.join(OUT, 'img')
    shutil.rmtree(img_dir, ignore_errors=True); os.makedirs(img_dir)
    body, total = [], 0
    for label, ref, new in pairs:
        stem = os.path.splitext(os.path.basename(new))[0]
        for tag, src in (('ref', ref), ('new', new)):
            subprocess.run(['pdftoppm', '-r', str(DPI), '-png', src, os.path.join(img_dir, f'{tag}-{stem}')], check=True)
        gone, added, na, nb = changed_zones(ref, new)
        n = sum(map(len, gone.values())) + sum(map(len, added.values()))
        total += n
        body.append(f'<h2>{label}: {na} pages online, {nb} pages local, {n} changed zones</h2>')
        width = len(str(max(na, nb)))
        for p in range(max(na, nb)):
            def fig(tag, cls, zones, count, caption):
                if p >= count: return f'<figure><figcaption>{caption} p.{p + 1}: <b>no page</b></figcaption></figure>'
                img = f'img/{tag}-{stem}-{str(p + 1).zfill(width)}.png'
                if not os.path.exists(os.path.join(OUT, img)): img = f'img/{tag}-{stem}-{p + 1}.png'
                z = zones.get(p, [])
                return f'<figure><figcaption>{caption} p.{p + 1}: <b>{len(z)}</b> zones</figcaption>{sheet(img, z, cls)}</figure>'
            body.append('<div class=page>' + fig('ref', 'del', gone, na, 'Online') + fig('new', 'ins', added, nb, 'Local') + '</div>')
    sub = ('Red boxes = text removed or changed (online), green boxes = text added or changed (local). '
           'Text-based: pure layout shifts are not boxed. <a href="index.html">All reports</a>')
    return page('PDF: online vs local', sub, ''.join(body)), total


# ---------- main ----------

def main():
    os.makedirs(OUT, exist_ok=True)
    refs = {}
    for name in ARTIFACTS:
        local = os.path.join(ROOT, name)
        if not os.path.exists(local): sys.exit(f'Missing local artifact {name}: run npm run gen-all first')
        refs[name] = os.path.join(OUT, 'ref-' + name)
        with urllib.request.urlopen(BASE_URL + name + '?nocache') as r, open(refs[name], 'wb') as f:
            f.write(r.read())

    links = []
    for name, out, title in [('resume.html', 'resume-diff.html', 'resume.html'),
                             ('resume.pdf', 'pdf-full-diff.html', 'resume.pdf (text)'),
                             ('resume-condensed.pdf', 'pdf-condensed-diff.html', 'resume-condensed.pdf (text)')]:
        doc, n = text_report(refs[name], os.path.join(ROOT, name), title)
        open(os.path.join(OUT, out), 'w', encoding='utf-8').write(doc)
        links.append((out, title, n))

    doc, n = visual_report([('Full PDF', refs['resume.pdf'], os.path.join(ROOT, 'resume.pdf')),
                            ('Condensed PDF', refs['resume-condensed.pdf'], os.path.join(ROOT, 'resume-condensed.pdf'))])
    open(os.path.join(OUT, 'pdf-visual-diff.html'), 'w', encoding='utf-8').write(doc)
    links.append(('pdf-visual-diff.html', 'PDF pages with changed zones', n))

    items = ''.join(f'<li><a href="{o}">{html.escape(t)}</a>: {n} changed zones</li>' for o, t, n in links)
    open(os.path.join(OUT, 'index.html'), 'w', encoding='utf-8').write(
        page('Resume: online vs local', f'Compared with {BASE_URL}', f'<ul>{items}</ul>'))
    for o, t, n in links: print(f'{t}: {n} changed zones -> {os.path.join(OUT, o)}')
    print(os.path.join(OUT, 'index.html'))


if __name__ == '__main__':
    main()
