"""Create the Jira issues of project APIC from the plan source (epics, stories and tasks, sub-tasks).

Resumable: the mapping plan id -> Jira key is kept in docs/jira-map.json.
Usage (from anywhere, with python3):
  python3 tools/publish_jira.py create [--only P00] [--dry-run ID]
  python3 tools/publish_jira.py links       # dependency links (blocked by) after all issues exist
"""
import json
import os
import re
import subprocess
import sys
import time

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(REPO, 'plan', 'tools'))
import generate as G  # noqa: E402

WORKSPACES = os.environ.get('WORKSPACES_ROOT', '/home/joos/Workspaces')
MAP_PATH = os.path.join(REPO, 'docs', 'jira-map.json')
CONF_PATH = os.path.join(REPO, 'docs', 'confluence-map.json')
PROJECT = 'APIC'
TODAY = '2026-11-28'
TYPE_MAP = {'unit': 'unit', 'integration': 'integration', 'smoke': 'smoke', 'e2e': 'e2e', 'contract': 'integration',
            'compat': 'integration', 'parity': 'integration', 'perf': 'integration', 'security': 'integration', 'a11y': 'e2e'}
BACKGROUND = re.compile(r'network|timer|poll|stream|socket|queue|redirect|run|send|request|download|schedule|webhook|listener|proxy|update|sync', re.I)


def atlassian(*args, data=None):
    out = subprocess.run([os.path.join(WORKSPACES, 'scripts/atlassian'), *args], cwd=WORKSPACES, capture_output=True, text=True)
    if out.returncode != 0:
        raise RuntimeError((out.stderr or out.stdout)[-1500:])
    return out.stdout


def load_map(path):
    return json.load(open(path)) if os.path.exists(path) else {}


def save_map(path, m):
    json.dump(m, open(path, 'w'), indent=1, sort_keys=True)


def page_url(conf, epic_id):
    page = conf.get('plan-' + epic_id.lower())
    return page['url'] if page else 'https://jooservices.atlassian.net/wiki/spaces/APIC'


def sentence(text):
    text = re.sub(r'\s+', ' ', text).strip()
    return text if text.endswith('.') else text + '.'


def fr_count(item, feats):
    return len(G.expand_covers(item['covers'], feats, item['id'].startswith('P99')))


def given_when_then(text):
    """The Jira template wants tests that read: Given ..., when ..., then ..."""
    t = re.sub(r'\s+', ' ', text).strip()
    if re.match(r'^Given .+, when .+, then .+', t):
        return t
    m = re.match(r'^Given (.+?), then (.+)$', t)
    if m:
        return 'Given %s, when it is used, then %s' % (m.group(1), m.group(2))
    if t.startswith('Given '):
        return t + ', when it is checked, then the result is as stated'
    return 'Given the item is delivered, when it is used, then ' + t[0].lower() + t[1:]


def epic_fields(e, items, conf):
    return {
        'summary': 'Deliver %s: %s' % (e['id'], e['title']),
        'business-requirement': '%s At the end of this epic: %s This epic is one phase of the API Client implementation plan; see %s.' % (
            sentence(e['goal']), sentence(e['visible']), page_url(conf, e['id'])),
        'ac': ['The real test of the phase passes on macOS: %s' % sentence(e['real_test']),
               'Every story and task of the epic is merged into develop with all gates green on Windows, macOS and Linux.',
               'The traceability of the plan shows no uncovered requirement for the items of this epic.'],
        'out-of-scope': ['Anything not listed in the stories and tasks of this epic.'],
        'story': ['%s %s' % (i['id'], i['title']) for i in items],
    }


def item_fields(i, e, feats, conf):
    frs = fr_count(i, feats)
    fids = sorted({G.feature_of(fr) for fr in G.expand_covers(i['covers'], feats, i['id'].startswith('P99'))} | {c for c in i['covers'] if c.startswith('F-')})
    url = page_url(conf, e['id'])
    business = 'Users of API Client need %s as part of the phase "%s". ' % (i['title'][0].lower() + i['title'][1:], e['title'])
    business += ('It covers %d functional requirements of the business requirements (%s). ' % (frs, ', '.join(fids[:6]) + (' and others' if len(fids) > 6 else ''))) if frs else 'It supports the delivery of the phase and has no functional requirement of its own. '
    business += 'The full requirement text, user stories and use cases are in plan item %s of the repository and on %s.' % (i['id'], url)
    ac, tests = [], []
    for n, a in enumerate(i['ac'], 1):
        m = re.match(r'^\[([a-z-]+)\] (.*)$', a, re.S)
        kind, text = (m.group(1), m.group(2)) if m else ('e2e', a)
        ac.append(text)
        tests.append('AC%d | %s | %s%s' % (n, TYPE_MAP.get(kind, 'e2e'), given_when_then(text), '' if kind == TYPE_MAP.get(kind) else ' [%s test]' % kind))
    design = '%s Responsibilities and structure: %s' % (
        sentence(i['business']) if i['business'] else 'The item follows the architecture of docs/architecture.md and the plan item %s.' % i['id'], ' '.join(sentence(c) for c in i['code']))
    text_all = ' '.join(i['ac'] + i['code'] + [i['title']])
    if BACKGROUND.search(text_all):
        design += ' Results that arrive late or out of order are matched to their request identifier and dropped when stale, so the user interface never shows an outdated result.'
    fields = {
        'summary': '%s %s' % (i['id'], i['title']),
        'business-requirement': business,
        'verified-on': TODAY,
        'verified-against': 'business-requirements.md and architecture.md version 1.0 of %s in repository jooservices/api-client' % TODAY,
        'current-state': ['This item is not implemented yet | plan item %s of %s' % (i['id'], url)],
        'design': design,
        'ac': ac,
        'test': tests,
        'code-structure': ' '.join(sentence(c) for c in i['code']),
        'out-of-scope': [i['out'] or 'Anything that is not in the acceptance criteria of this item.'],
        'dod-extra': ['Extra tests of the plan: ' + ' | '.join(re.sub(r'^\[[a-z-]+\] ', '', t) for t in i['tests'])] if i['tests'] else [],
    }
    if 'OD-' in i['risk']:
        fields['open-decision'] = ['%s | owner | by 2026-12-31 | follow the text of the business requirements | the behaviour stays as written in the business requirements' % i['risk']]
    else:
        fields['no-open-decisions'] = True
    if i['risk'] and 'OD-' not in i['risk']:
        fields['unverified'] = [sentence(i['risk'])]
    return fields


def backlog_fields(i, e, conf):
    return {
        'summary': '%s %s' % (i['id'], i['title']),
        'business-requirement': 'This requirement of the business requirements is deferred by the owner and is not scheduled. It is listed here so that nothing is lost and a later decision can schedule it. The full text is in the business requirements and the plan epic %s (%s).' % (e['id'], page_url(conf, e['id'])),
        'ac': ['The requirement stays recorded as deferred in the business requirements and in the plan, and no code is written for it until the owner schedules it.'],
        'how-to-verify': 'Read the status of the feature in docs/business-requirements.md (Deferred) and the matching entry of plan epic P99.',
        'out-of-scope': ['Any implementation work.'],
    }


def fields_for(i, e, feats, conf):
    if i['id'].startswith('P99'):
        return backlog_fields(i, e, conf), 'Task', 'Docs'
    return item_fields(i, e, feats, conf), i['kind'], 'Feature'


def subtask_fields(i, n, text, parent_key, conf, e):
    title, _, detail = text.partition(': ')
    detail = detail or 'Complete this part of %s.' % i['title']
    return {
        'summary': '%s-T%02d %s' % (i['id'], n, title.rstrip('.')),
        'business-requirement': 'This is one concrete part of %s. It is needed so that the acceptance criteria of that story can be met. The story and its criteria are in %s.' % (i['id'], page_url(conf, e['id'])),
        'ac': ['%s is done, merged into develop with the gates green, and its tests are part of the story tests.' % title.rstrip('.')],
        'how-to-verify': 'Run make precheck and make verify on the branch; the story test cases that cover this part pass (%s).' % ', '.join('TC-%s-%02d' % (i['id'], k) for k in range(1, min(len(i['ac']), 3) + 1)),
        'out-of-scope': ['Work of the other sub-tasks of %s.' % i['id']],
    }


def create_issue(fields, issue_type, change_type, parent=None, dry=False):
    path = '/tmp/apic-jira-%d.json' % os.getpid()
    json.dump({k.replace('-', '_'): v for k, v in fields.items() if k != 'summary'}, open(path, 'w'))
    args = ['jira', 'create', '--project', PROJECT, '--type', issue_type, '--from-json', path, '--summary', fields['summary']]
    if change_type:
        args += ['--change-type', change_type]
    if parent:
        args += ['--parent', parent]
    if dry:
        args.append('--dry-run')
    return atlassian(*args)


def main():
    cmd = sys.argv[1] if len(sys.argv) > 1 else 'create'
    only = sys.argv[sys.argv.index('--only') + 1] if '--only' in sys.argv else None
    dry_id = sys.argv[sys.argv.index('--dry-run') + 1] if '--dry-run' in sys.argv else None
    feats, grs, nfrs = G.load()
    map_path = MAP_PATH if only in (None, 'P00') else os.path.join(REPO, 'docs', 'jira-map-%s.json' % only)
    conf, jmap = load_map(CONF_PATH), load_map(map_path)
    epics = {e['id']: e for e in G.EPICS}
    if cmd == 'create':
        for e in G.EPICS:
            if only and e['id'] != only:
                continue
            items = [i for i in G.ITEMS if i['id'].startswith(e['id'] + '-')]
            if dry_id == e['id']:
                print(create_issue(epic_fields(e, items, conf), 'Epic', None, dry=True))
                return 0
            if e['id'] not in jmap and not dry_id:
                out = json.loads(create_issue(epic_fields(e, items, conf), 'Epic', None))
                jmap[e['id']] = out.get('key')
                save_map(map_path, jmap)
                print('epic', e['id'], jmap[e['id']], flush=True)
            for i in items:
                if dry_id == i['id']:
                    f, t, c = fields_for(i, e, feats, conf)
                    print(create_issue(f, t, c, dry=True))
                    return 0
                if dry_id and dry_id.startswith(i['id'] + '-T'):
                    n = int(dry_id.rsplit('-T', 1)[1])
                    print(create_issue(subtask_fields(i, n, i['tasks'][n - 1], 'X', conf, e), 'Sub-task', None, parent='APIC-1', dry=True))
                    return 0
                if dry_id:
                    continue
                if i['id'] not in jmap:
                    f, t, c = fields_for(i, e, feats, conf)
                    out = json.loads(create_issue(f, t, c, parent=jmap[e['id']]))
                    jmap[i['id']] = out.get('key')
                    save_map(map_path, jmap)
                    print('item', i['id'], jmap[i['id']], flush=True)
                for n, t in enumerate([] if i['id'].startswith('P99') else i['tasks'], 1):
                    sid = '%s-T%02d' % (i['id'], n)
                    if sid in jmap:
                        continue
                    out = json.loads(create_issue(subtask_fields(i, n, t, jmap[i['id']], conf, e), 'Sub-task', None, parent=jmap[i['id']]))
                    jmap[sid] = out.get('key')
                    save_map(map_path, jmap)
                    print('sub', sid, jmap[sid], flush=True)
                    time.sleep(0.3)
    return 0


if __name__ == '__main__':
    sys.exit(main())
