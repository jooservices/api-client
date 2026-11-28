const MODULE = '^modules/([^/]+)/(src/)?';
const LIBS =
  '^(better-sqlite3|kysely|postman-runtime|postman-sandbox|postman-collection|ws|mqtt|socket\\.io-client|@grpc/.*|@confluentinc/.*)$';

/** Architecture rules R1-R8 (docs/architecture.md section 5.3). */
module.exports = {
  forbidden: [
    {
      name: 'R1-domain-inward',
      severity: 'error',
      comment: 'domain imports only its own domain',
      from: { path: MODULE + 'domain/' },
      to: { path: '^(modules/[^/]+/(src/)?(application|adapters)/|platform/|apps/)' },
    },
    {
      name: 'R1-application-inward',
      severity: 'error',
      comment: 'application never imports adapters',
      from: { path: MODULE + 'application/' },
      to: { path: '^modules/[^/]+/(src/)?adapters/' },
    },
    {
      name: 'R2-module-boundary',
      severity: 'error',
      comment: 'other modules only through index.ts',
      from: { path: MODULE },
      to: { path: '^modules/[^/]+/(src/)?(?!index\\.ts$)', pathNot: '^modules/$1/' },
    },
    { name: 'R3-no-cycles', severity: 'error', from: {}, to: { circular: true } },
    { name: 'R4-platform-business-free', severity: 'error', from: { path: '^platform/' }, to: { path: '^modules/' } },
    {
      name: 'R5-front-ends-thin',
      severity: 'error',
      from: { path: '^apps/' },
      to: { path: '^modules/[^/]+/(src/)?(domain|application|adapters)/' },
    },
    {
      name: 'R6-renderer-isolation',
      severity: 'error',
      from: { path: '^apps/desktop/src/renderer/' },
      to: { path: '^platform/storage/', dependencyTypesNot: ['type-only'] },
    },
    {
      name: 'R6-renderer-no-node',
      severity: 'error',
      from: { path: '^apps/desktop/src/renderer/' },
      to: { dependencyTypes: ['core'] },
    },
    {
      name: 'R7-third-party-containment',
      severity: 'error',
      from: { pathNot: '(/adapters/|^platform/storage/|^platform/testing/|\\.test\\.tsx?$|\\.e2e\\.ts$|/e2e/)' },
      to: { dependencyTypes: ['npm'], path: LIBS.replace('^', 'node_modules/').replace('$', '') },
    },
    {
      name: 'R8-no-test-code-in-production',
      severity: 'error',
      from: { pathNot: '(\\.test\\.ts$|\\.contract\\.ts$|^tests/|^platform/testing/)' },
      to: { path: '(^platform/testing/|\\.test\\.ts$)' },
    },
  ],
  options: {
    tsConfig: { fileName: 'tsconfig.json' },
    doNotFollow: { path: 'node_modules' },
    exclude: { path: '/(out|stage|release|release-e2e|node_modules)/' },
  },
};
