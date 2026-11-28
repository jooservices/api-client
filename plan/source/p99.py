epic('P99', 'Deferred backlog',
     goal='Keep every deferred BR requirement visible and traceable. Nothing here is scheduled; an item moves into a real epic only by an owner decision (BR GR-30).',
     visible='Nothing is built. This page lists every deferred feature and every deferred requirement of in-scope features.',
     real_test='None until the owner schedules an item.')

DEFERRED = [
    ('P99-S01', 'Cloud accounts, sync and two-factor authentication', 'F-ACC-06'),
    ('P99-S02', 'Team, partner and public workspaces', 'F-WS-02'),
    ('P99-S03', 'Guided Auth for public APIs', 'F-AUTH-14'),
    ('P99-S04', 'AI requests', 'F-PROT-12'),
    ('P99-S05', 'Shared variable values', 'F-VAR-09'),
    ('P99-S06', 'Shared vault', 'F-VLT-05'),
    ('P99-S07', 'Fork, pull request, merge, dependencies', 'F-COL-07'),
    ('P99-S08', 'Hosted mock servers', 'F-MOCK-07'),
    ('P99-S09', 'MCP toolsets', 'F-DES-09'),
    ('P99-S10', 'Published documentation, custom domains, run button, Fern', 'F-DOC-04'),
    ('P99-S11', 'Cloud-only CLI commands', 'F-CLI-15'),
    ('P99-S12', 'Platform REST API', 'F-PAPI-01'),
    ('P99-S13', 'Collaboration: sharing, comments, live sessions, version control, updates, teams, networks, public elements', 'F-COLLAB-01 F-COLLAB-02 F-COLLAB-03 F-COLLAB-04 F-COLLAB-05 F-COLLAB-06 F-COLLAB-07 F-COLLAB-08 F-COLLAB-09 F-COLLAB-10'),
    ('P99-S14', 'AI: Agent Mode, cloud automations, Context Graph, coding-agent plugin, MCP server, AI gateway, other AI-assisted features', 'F-AI-01 F-AI-02 F-AI-03 F-AI-04 F-AI-05 F-AI-06 F-AI-07'),
    ('P99-S15', 'Monitors', 'F-MON-01'),
    ('P99-S16', 'API Catalog, governance groups, scorecards', 'F-GOV-01'),
    ('P99-S17', 'Insights', 'F-INS-01'),
    ('P99-S18', 'Reports', 'F-REP-01'),
    ('P99-S19', 'SDK generator and CLI generator', 'F-PUB-01 F-PUB-02'),
    ('P99-S20', 'Administration, security and enterprise', 'F-ADM-01'),
    ('P99-S21', 'Third-party integrations', 'F-INT-01'),
    ('P99-S22', 'Billing and plans (not applicable: API Client is free)', 'F-BILL-01'),
    ('P99-S23', 'Deferred parts of in-scope features', 'FR-AUTH-08-6 FR-PROT-10-5 FR-PROT-11-3 FR-EX-01-6 FR-VAR-02-7 FR-COL-01-3 FR-COL-05-3 FR-RUN-02-6 FR-RUN-05-4 FR-PERF-01-1 FR-MOCK-01-8 FR-DES-01-6 FR-CAP-03-4 FR-CAP-04-3 FR-FLOW-01-2 FR-FLOW-01-8 FR-FLOW-01-12 FR-FLOW-01-15 FR-FLOW-01-18 FR-CLI-14-1 FR-CLI-14-2 FR-SEC-01-4 FR-INT-02-6'),
]
for iid, title, covers in DEFERRED:
    item(iid, title, kind='Story', covers=covers,
         business='Deferred by the BR (status Deferred (cloud), Deferred (AI) or Not applicable). The full requirement text is in the BR; the architecture states where it would attach (architecture Section 15.3).',
         out='Everything, until the owner schedules it.')
