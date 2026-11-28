"""Publish the API Client documents to the Confluence space APIC.

The repository is the source of truth; this script generates the pages from it.
Usage (from the Workspaces root, with the Workspaces .venv python):
  .venv/bin/python <repo>/tools/publish_confluence.py create   # first publication, writes docs/confluence-map.json
  .venv/bin/python <repo>/tools/publish_confluence.py update   # refresh every page already in the map
"""
import glob
import json
import os
import re
import subprocess
import sys

from markdown_it import MarkdownIt

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WORKSPACES = os.environ.get('WORKSPACES_ROOT', '/home/joos/Workspaces')
MAP_PATH = os.path.join(REPO, 'docs', 'confluence-map.json')
SPACE = 'APIC'
HOME_ID = '22642802'
BASE = 'https://jooservices.atlassian.net/wiki'
MD = MarkdownIt('commonmark', {'xhtmlOut': True}).enable('table')
TMP = os.environ.get('TMPDIR', '/tmp') + '/apic-confluence'


def html(markdown_text):
    return MD.render(markdown_text)


def atlassian(*args):
    out = subprocess.run([os.path.join(WORKSPACES, 'scripts/atlassian'), *args], cwd=WORKSPACES,
                         capture_output=True, text=True)
    if out.returncode != 0:
        raise RuntimeError('atlassian %s failed: %s' % (' '.join(args[:3]), (out.stderr or out.stdout)[-400:]))
    return out.stdout


def split_sections(text):
    """Return (preamble, [(heading, body)]) split on top-level '## ' headings."""
    parts = re.split(r'^## ', text, flags=re.M)
    return parts[0], [(p.split('\n', 1)[0].strip(), p.split('\n', 1)[1] if '\n' in p else '') for p in parts[1:]]


def clean_title(prefix, heading):
    heading = re.sub(r'^Appendix ([AB])\.? ?', r'Appendix \1 ', heading)
    return ('%s · %s' % (prefix, heading))[:250]


def build_pages():
    """Ordered list of (key, parent_key, title, markdown)."""
    pages = []
    br = open(os.path.join(REPO, 'docs', 'business-requirements.md'), encoding='utf-8').read()
    pre, secs = split_sections(br)
    pages.append(('br', 'home', 'Business Requirements', pre + '\n\nThe sections of this document are the child pages of this page. The repository file `docs/business-requirements.md` is the source of truth.'))
    for i, (h, b) in enumerate(secs):
        pages.append(('br-%02d' % i, 'br', clean_title('BR', h), '## ' + h + '\n' + b))
    arch = open(os.path.join(REPO, 'docs', 'architecture.md'), encoding='utf-8').read()
    pre, secs = split_sections(arch)
    pages.append(('infra', 'home', 'Infrastructure (Architecture)', pre + '\n\nThe sections of this document are the child pages of this page. The repository file `docs/architecture.md` is the source of truth.'))
    for i, (h, b) in enumerate(secs):
        pages.append(('infra-%02d' % i, 'infra', clean_title('Infra', h), '## ' + h + '\n' + b))
    design = open(os.path.join(REPO, 'design', 'README.md'), encoding='utf-8').read() if os.path.exists(os.path.join(REPO, 'design', 'README.md')) else '# Design\n\nThe clickable UI prototype is attached to this page (prototype.html).'
    pages.append(('design', 'home', 'Design', design))
    readme = open(os.path.join(REPO, 'plan', 'README.md'), encoding='utf-8').read()
    pages.append(('plan', 'home', 'Implementation Plan', readme + '\n\nThe epics are the child pages of this page. Each epic is one Jira Epic of project APIC.'))
    pages.append(('plan-trace', 'plan', 'Plan · Traceability', open(os.path.join(REPO, 'plan', 'traceability.md'), encoding='utf-8').read()))
    for path in sorted(glob.glob(os.path.join(REPO, 'plan', 'p[0-9][0-9]-*.md'))):
        text = open(path, encoding='utf-8').read()
        key = os.path.basename(path).split('-')[0]
        title = re.sub(r'^# ', '', text.split('\n', 1)[0]).replace(' — ', ' · ')
        pages.append(('plan-' + key, 'plan', 'Plan · ' + title, text))
    return pages


def write_body(key, markdown_text):
    os.makedirs(TMP, exist_ok=True)
    path = os.path.join(TMP, key + '.html')
    open(path, 'w', encoding='utf-8').write(html(markdown_text))
    return path


def load_map():
    return json.load(open(MAP_PATH)) if os.path.exists(MAP_PATH) else {'home': {'id': HOME_ID, 'title': 'API Client'}}


def save_map(m):
    os.makedirs(os.path.dirname(MAP_PATH), exist_ok=True)
    json.dump(m, open(MAP_PATH, 'w'), indent=1, sort_keys=True)


def create():
    m = load_map()
    for key, parent, title, md in build_pages():
        if key in m:
            continue
        out = atlassian('confluence', 'create', '--parent-id', m[parent]['id'], '--title', title, '--body-file', write_body(key, md))
        data = json.loads(out)
        page_id = str(data['pageId'])
        m[key] = {'id': page_id, 'title': title, 'url': '%s/spaces/%s/pages/%s' % (BASE, SPACE, page_id)}
        save_map(m)
        print('created', key, page_id, title)
    return 0


def update():
    m = load_map()
    for key, parent, title, md in build_pages():
        if key not in m:
            continue
        atlassian('confluence', 'update', m[key]['id'], '--marker', 'x', '--body-file', write_body(key, md))
        print('updated', key)
    return 0


if __name__ == '__main__':
    cmd = sys.argv[1] if len(sys.argv) > 1 else 'create'
    sys.exit({'create': create, 'update': update}[cmd]())
