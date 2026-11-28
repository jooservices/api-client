"""Generate the API Client implementation plan from the source data and check it against the BR.

Usage: python3 -I plan/tools/generate.py   (run from projects/api-client)
Exit code 0 when every coverage check passes, 1 otherwise.
"""
import glob
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
BR_PATH = os.path.join(ROOT, 'docs', 'business-requirements.md')
PLAN = os.path.join(ROOT, 'plan')


def parse_br():
    text = open(BR_PATH, encoding='utf-8').read()
    feats = {}
    parts = re.split(r'^### (F-[A-Z]+-\d+) ([^\n]+)\n', text, flags=re.M)
    for i in range(1, len(parts), 3):
        fid, name, body = parts[i], parts[i + 1].strip(), parts[i + 2].split('\n## ')[0]
        status = re.search(r'\*\*Status:\*\* ([^\n]+)', body).group(1)
        frs = []
        for line in body.split('\n'):
            found = list(re.finditer(r'(FR-[A-Z]+-\d+-\d+):\s*([^\n]*?)(?=\s*FR-[A-Z]+-\d+-\d+:|$)', line))
            lead = re.match(r'^\s*- (FR-[A-Z]+-\d+-\d+)\s+(.*)$', line)
            if lead and not any(m.start() < 6 for m in found):
                found = [lead] + found
            for m in found:
                fr, txt = m.group(1), m.group(2).strip()
                if not any(f[0] == fr for f in frs):
                    frs.append((fr, txt))
        us = re.findall(r'(US-[A-Z]+-\d+-\d+): ([^\n]+)', body)
        uc = re.findall(r'(UC-[A-Z]+-\d+)[^\n]*', body)
        feats[fid] = dict(name=name, status=status, frs=frs, us=us, uc=uc, body=body)
    grs = dict(re.findall(r'^\| (GR-\d+) \| ([^\n]+) \|$', text, flags=re.M))
    nfrs = dict(re.findall(r'^\| (NFR-[A-Z0-9]+-\d+) \| ([^\n]+) \|$', text, flags=re.M))
    return feats, grs, nfrs


def fr_deferred(feature, fr_text):
    status = feature['status']
    if status.startswith('Deferred') or status.startswith('Not applicable'):
        return True
    return 'Deferred' in fr_text


EPICS, ITEMS = [], []


def epic(eid, title, goal, visible, real_test, deps=''):
    EPICS.append(dict(id=eid, title=title, goal=goal, visible=visible, real_test=real_test, deps=deps))


def item(iid, title, kind='Story', covers='', gr='', nfr='', deps='', ac=(), tests=(), code=(), tasks=(),
         out='', demo='', risk='', business=''):
    ITEMS.append(dict(id=iid, title=title, kind=kind, covers=covers.split(), gr=gr.split(), nfr=nfr.split(),
                      deps=deps.split(), ac=list(ac), tests=list(tests), code=list(code), tasks=list(tasks),
                      out=out, demo=demo, risk=risk, business=business))


def expand_covers(tokens, feats, include_deferred=False):
    """Return the FR ids an item covers. A token is a feature id (all its non-deferred FRs),
    an FR id, or an FR range FR-X-n-a..b."""
    out = []
    for tok in tokens:
        if tok.startswith('F-'):
            f = feats[tok]
            out += [fr for fr, txt in f['frs'] if include_deferred or not fr_deferred(f, txt)]
        elif '..' in tok:
            base, rng = tok.rsplit('-', 1)
            a, b = rng.split('..')
            out += ['%s-%d' % (base, n) for n in range(int(a), int(b) + 1)]
        else:
            out.append(tok)
    return out


def feature_of(fr):
    return 'F-' + '-'.join(fr.split('-')[1:3])


def render(feats, grs, nfrs):
    fr_text = {fr: txt for f in feats.values() for fr, txt in f['frs']}
    os.makedirs(PLAN, exist_ok=True)
    for e in EPICS:
        items = [i for i in ITEMS if i['id'].startswith(e['id'] + '-')]
        lines = ['# %s — %s' % (e['id'], e['title']), '',
                 '| Item | Value |', '|---|---|',
                 '| Jira type | Epic |',
                 '| Goal | %s |' % e['goal'],
                 '| Visible and usable at the end | %s |' % e['visible'],
                 '| Real test that closes the phase | %s |' % e['real_test'],
                 '| Depends on | %s |' % (e['deps'] or '—'),
                 '| Stories and tasks | %d |' % len(items), '',
                 'Read the plan rules in `README.md` first. The Definition of Done of `README.md` Section 4 applies to every item below in addition to its own criteria.', '',
                 '## Contents', '']
        for i in items:
            lines.append('- %s %s — %s' % (i['kind'], i['id'], i['title']))
        for i in items:
            frs = expand_covers(i['covers'], feats, i['id'].startswith('P99'))
            fids = sorted({feature_of(fr) for fr in frs} | {t for t in i['covers'] if t.startswith('F-')})
            lines += ['', '---', '', '## %s %s — %s' % (i['kind'], i['id'], i['title']), '']
            lines += ['**Jira type:** %s (parent: Epic %s)' % (i['kind'], e['id']), '']
            if i['business']:
                lines += ['**Business requirement:** ' + i['business'], '']
            if fids:
                lines += ['**BR features:** ' + ', '.join('%s %s' % (f, feats[f]['name']) for f in fids if f in feats), '']
            if frs:
                lines += ['**Functional requirements covered:**', '']
                for fr in frs:
                    lines.append('- %s: %s' % (fr, fr_text.get(fr, '(see BR)')[:220]))
                lines.append('')
            if i['gr']:
                lines += ['**Global rules applied:** ' + '; '.join('%s %s' % (g, grs.get(g, '')[:140]) for g in i['gr']), '']
            if i['nfr']:
                lines += ['**Non-functional requirements:** ' + '; '.join('%s %s' % (n, nfrs.get(n, '')[:140]) for n in i['nfr']), '']
            us = [u for f in fids if f in feats for u in feats[f]['us']]
            if us:
                lines += ['**User stories (from the BR):**', ''] + ['- %s: %s' % u for u in us] + ['']
            ucs = [u for f in fids if f in feats for u in feats[f]['uc']]
            if ucs:
                lines += ['**Use cases (from the BR):** ' + ', '.join(sorted(set(ucs))), '']
            if i['ac']:
                lines += ['**Acceptance criteria:**', '']
                for n, a in enumerate(i['ac'], 1):
                    lines.append('%d. AC-%s-%02d: %s' % (n, i['id'], n, re.sub(r'^\[[a-z-]+\] ', '', a)))
                lines.append('')
            tc = []
            for n, a in enumerate(i['ac'], 1):
                m = re.match(r'^\[([a-z-]+)\] (.*)', a)
                kind, txt = (m.group(1), m.group(2)) if m else ('e2e', a)
                tc.append((kind, 'Verifies AC-%s-%02d. %s' % (i['id'], n, txt)))
            for t in i['tests']:
                m = re.match(r'^\[([a-z-]+)\] (.*)', t)
                tc.append((m.group(1), m.group(2)) if m else ('unit', t))
            if tc:
                lines += ['**Test cases:**', '', '| ID | Type | Case |', '|---|---|---|']
                for n, (k, t) in enumerate(tc, 1):
                    lines.append('| TC-%s-%02d | %s | %s |' % (i['id'], n, k, t.replace('|', '\\|')))
                lines.append('')
            if i['code']:
                lines += ['**Code structure:**', ''] + ['- ' + c for c in i['code']] + ['']
            if i['tasks']:
                lines += ['**Sub-tasks:**', '', '| ID | Sub-task | Detail |', '|---|---|---|']
                for n, t in enumerate(i['tasks'], 1):
                    title, _, detail = t.partition(': ')
                    lines.append('| %s-T%02d | %s | %s |' % (i['id'], n, title, detail.replace('|', '\\|')))
                lines.append('')
            lines += ['**Dependencies:** ' + (', '.join(i['deps']) if i['deps'] else 'none beyond the epic dependencies'), '']
            if i['risk']:
                lines += ['**Risks and spikes:** ' + i['risk'], '']
            lines += ['**Out of scope:** ' + (i['out'] or 'anything not listed in the acceptance criteria'), '']
            if i['demo']:
                lines += ['**Demo (what the owner does to see it):** ' + i['demo'], '']
            lines += ['**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.', '']
        name = '%s-%s.md' % (e['id'].lower(), re.sub(r'[^a-z0-9]+', '-', e['title'].lower()).strip('-'))
        open(os.path.join(PLAN, name), 'w', encoding='utf-8').write('\n'.join(lines) + '\n')
        e['file'] = name


def check(feats, grs, nfrs):
    problems = []
    covered = {}
    for i in ITEMS:
        for fr in expand_covers(i['covers'], feats, i['id'].startswith('P99')):
            covered.setdefault(fr, []).append(i['id'])
    all_frs = {fr: (fid, txt) for fid, f in feats.items() for fr, txt in f['frs']}
    for fr in covered:
        if fr not in all_frs:
            problems.append('unknown FR referenced: %s by %s' % (fr, covered[fr]))
    needed = [fr for fr, (fid, txt) in all_frs.items() if not fr_deferred(feats[fid], txt)]
    deferred = [fr for fr, (fid, txt) in all_frs.items() if fr_deferred(feats[fid], txt)]
    missing = [fr for fr in needed if fr not in covered]
    deferred_missing = [fr for fr in deferred if fr not in covered]
    gr_cov = {g for i in ITEMS for g in i['gr']}
    nfr_cov = {n for i in ITEMS for n in i['nfr']}
    feat_cov = {feature_of(fr) for fr in covered} | {t for i in ITEMS for t in i['covers'] if t.startswith('F-')}
    for fr in missing:
        problems.append('FR not covered: ' + fr)
    for fr in deferred_missing:
        problems.append('deferred FR not in the backlog: ' + fr)
    for g in grs:
        if g not in gr_cov:
            problems.append('GR not covered: ' + g)
    for n in nfrs:
        if n not in nfr_cov:
            problems.append('NFR not covered: ' + n)
    for f in feats:
        if f not in feat_cov:
            problems.append('feature not covered: ' + f)
    ids = [i['id'] for i in ITEMS]
    for d in {x for x in ids if ids.count(x) > 1}:
        problems.append('duplicate item id: ' + d)
    for i in ITEMS:
        if i['kind'] in ('Story', 'Task') and not i['id'].startswith('P99'):
            for field in ('ac', 'code', 'tasks'):
                if not i[field]:
                    problems.append('%s has no %s' % (i['id'], field))
        for d in i['deps']:
            if d not in ids and d not in [e['id'] for e in EPICS]:
                problems.append('%s depends on unknown %s' % (i['id'], d))
    return problems, covered, needed, deferred


def write_traceability(feats, grs, nfrs, covered, needed, deferred, problems):
    lines = ['# Traceability: business requirements to plan items', '',
             'Generated by `plan/tools/generate.py` from `docs/business-requirements.md` and `plan/source/*.py`. Do not edit by hand.', '',
             '| Measure | Count |', '|---|---|',
             '| Epics | %d |' % len(EPICS),
             '| Stories | %d |' % sum(1 for i in ITEMS if i['kind'] == 'Story'),
             '| Tasks (non-story work under an epic) | %d |' % sum(1 for i in ITEMS if i['kind'] == 'Task'),
             '| Sub-tasks | %d |' % sum(len(i['tasks']) for i in ITEMS),
             '| Acceptance criteria | %d |' % sum(len(i['ac']) for i in ITEMS),
             '| Test cases | %d |' % sum(len(i['ac']) + len(i['tests']) for i in ITEMS),
             '| In-scope functional requirements | %d, covered %d |' % (len(needed), sum(1 for fr in needed if fr in covered)),
             '| Deferred functional requirements (backlog) | %d, listed %d |' % (len(deferred), sum(1 for fr in deferred if fr in covered)),
             '| Global rules | %d, covered %d |' % (len(grs), len({g for i in ITEMS for g in i['gr']} & set(grs))),
             '| Non-functional requirements | %d, covered %d |' % (len(nfrs), len({n for i in ITEMS for n in i['nfr']} & set(nfrs))),
             '| Coverage problems | %d |' % len(problems), '']
    if problems:
        lines += ['## Problems', ''] + ['- ' + p for p in problems] + ['']
    lines += ['## Features', '', '| Feature | Name | Status | Plan items |', '|---|---|---|---|']
    for fid, f in feats.items():
        its = sorted({i for fr, _ in f['frs'] for i in covered.get(fr, [])} |
                     {i['id'] for i in ITEMS if fid in i['covers']})
        lines.append('| %s | %s | %s | %s |' % (fid, f['name'], f['status'].split(' (')[0], ', '.join(its)))
    lines += ['', '## Functional requirements', '', '| FR | Plan items |', '|---|---|']
    for fid, f in feats.items():
        for fr, _ in f['frs']:
            lines.append('| %s | %s |' % (fr, ', '.join(covered.get(fr, ['NOT COVERED']))))
    lines += ['', '## Global rules', '', '| Rule | Plan items |', '|---|---|']
    for g in grs:
        lines.append('| %s | %s |' % (g, ', '.join(i['id'] for i in ITEMS if g in i['gr'])))
    lines += ['', '## Non-functional requirements', '', '| NFR | Plan items |', '|---|---|']
    for n in nfrs:
        lines.append('| %s | %s |' % (n, ', '.join(i['id'] for i in ITEMS if n in i['nfr'])))
    open(os.path.join(PLAN, 'traceability.md'), 'w', encoding='utf-8').write('\n'.join(lines) + '\n')


def load():
    """Parse the BR and execute the plan sources; returns (features, global rules, NFRs)."""
    feats, grs, nfrs = parse_br()
    ns = {'epic': epic, 'item': item}
    for path in sorted(glob.glob(os.path.join(PLAN, 'source', '*.py'))):
        exec(compile(open(path, encoding='utf-8').read(), path, 'exec'), ns)
    return feats, grs, nfrs


def main():
    feats, grs, nfrs = load()
    render(feats, grs, nfrs)
    problems, covered, needed, deferred = check(feats, grs, nfrs)
    write_traceability(feats, grs, nfrs, covered, needed, deferred, problems)
    print('epics %d, items %d, sub-tasks %d, problems %d' % (
        len(EPICS), len(ITEMS), sum(len(i['tasks']) for i in ITEMS), len(problems)))
    for p in problems[:400]:
        print('  ' + p)
    return 1 if problems else 0


if __name__ == '__main__':
    sys.exit(main())
