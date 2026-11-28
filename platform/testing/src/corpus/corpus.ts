export interface CorpusCase {
  readonly id: string;
  readonly group: string;
  readonly collection: object;
}

interface Request {
  readonly path: string;
  readonly method?: string;
  readonly auth?: object;
  readonly body?: string;
  readonly header?: readonly { key: string; value: string }[];
}

const line = (text: string): string => text;

function collection(id: string, request: Request, tests: readonly string[], pre: readonly string[] = []): object {
  const events = [
    ...(pre.length > 0 ? [{ listen: 'prerequest', script: { exec: pre.map(line) } }] : []),
    { listen: 'test', script: { exec: tests.map(line) } },
  ];
  return {
    info: { name: id, schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json' },
    variable: [{ key: 'collectionVar', value: 'cv' }],
    item: [
      {
        name: id,
        event: events,
        request: {
          method: request.method ?? 'GET',
          header: request.header ?? [],
          url: `{{baseUrl}}${request.path}`,
          ...(request.auth === undefined ? {} : { auth: request.auth }),
          ...(request.body === undefined ? {} : { body: { mode: 'raw', raw: request.body } }),
        },
      },
    ],
  };
}

const ok = "pm.test('status is 200', () => pm.response.to.have.status(200));";
const header = (name: string): string => `pm.response.json().headers['${name}']`;

type Group = [group: string, request: Request, tests: readonly string[], pre?: readonly string[]];

const GROUPS: readonly Group[] = [
  [
    'pm.info',
    { path: '/echo' },
    [
      ok,
      "pm.test('info', () => { pm.expect(pm.info.requestName).to.equal('pm.info'); pm.expect(pm.info.eventName).to.equal('test'); });",
    ],
  ],
  [
    'pm.request',
    { path: '/echo?a=1', method: 'POST', body: 'hello' },
    [
      ok,
      "pm.test('request', () => { pm.expect(pm.request.method).to.equal('POST'); pm.expect(pm.request.url.query.get('a')).to.equal('1'); });",
    ],
  ],
  [
    'pm.response',
    { path: '/echo' },
    [
      ok,
      "pm.test('response', () => { pm.expect(pm.response.code).to.equal(200); pm.expect(pm.response.headers.get('Content-Type')).to.include('json'); pm.expect(pm.response.text()).to.be.a('string'); pm.expect(pm.response.responseTime).to.be.a('number'); });",
    ],
  ],
  [
    'pm.environment',
    { path: '/echo' },
    [
      ok,
      "pm.test('environment', () => { pm.environment.set('e', 'ev'); pm.expect(pm.environment.get('e')).to.equal('ev'); pm.environment.unset('e'); pm.expect(pm.environment.has('e')).to.equal(false); });",
    ],
  ],
  [
    'pm.globals',
    { path: '/echo' },
    [ok, "pm.test('globals', () => { pm.globals.set('g', 'gv'); pm.expect(pm.globals.get('g')).to.equal('gv'); });"],
  ],
  [
    'pm.collectionVariables',
    { path: '/echo' },
    [
      ok,
      "pm.test('collection variables', () => { pm.expect(pm.collectionVariables.get('collectionVar')).to.equal('cv'); pm.collectionVariables.set('n', '1'); pm.expect(pm.collectionVariables.get('n')).to.equal('1'); });",
    ],
  ],
  [
    'pm.variables',
    { path: '/echo' },
    [
      ok,
      "pm.test('variables', () => { pm.variables.set('v', 'vv'); pm.expect(pm.variables.get('v')).to.equal('vv'); pm.expect(pm.variables.replaceIn('{{v}}-x')).to.equal('vv-x'); });",
    ],
  ],
  [
    'pm.iterationData',
    { path: '/echo' },
    [ok, "pm.test('iteration data', () => { pm.expect(pm.iterationData.get('missing')).to.equal(undefined); });"],
  ],
  [
    'pm.test and pm.expect',
    { path: '/echo' },
    [
      ok,
      "pm.test('chai', () => { pm.expect([1, 2, 3]).to.have.lengthOf(3); pm.expect({ a: 1 }).to.have.property('a', 1); pm.expect('abc').to.match(/b/); });",
    ],
  ],
  [
    'pm.cookies',
    { path: '/cookie' },
    [
      ok,
      "pm.test('cookies', () => { pm.expect(pm.cookies.has('session')).to.equal(true); pm.expect(pm.cookies.get('session')).to.equal('abc123'); });",
    ],
  ],
  [
    'pm.execution',
    { path: '/echo' },
    [ok, "pm.test('execution', () => { pm.expect(pm.execution.location.current).to.equal('pm.execution'); });"],
  ],
  [
    'pm.sendRequest',
    { path: '/echo' },
    [
      ok,
      "pm.sendRequest(pm.variables.replaceIn('{{baseUrl}}/echo?via=send'), (error, res) => { pm.test('sendRequest', () => { pm.expect(error).to.equal(null); pm.expect(res.json().query).to.equal('?via=send'); }); });",
    ],
  ],
  [
    'pm.visualizer',
    { path: '/echo' },
    [ok, "pm.test('visualizer', () => { pm.visualizer.set('<p>{{x}}</p>', { x: 1 }); });"],
  ],
  [
    'pre-request script',
    { path: '/echo' },
    [ok, "pm.test('header set before sending', () => pm.expect(" + header('x-pre') + ").to.equal('1'));"],
    ["pm.request.headers.add({ key: 'X-Pre', value: '1' });"],
  ],
  [
    'redirect',
    { path: '/redirect' },
    [ok, "pm.test('followed', () => pm.expect(pm.response.json().path).to.equal('/echo'));"],
  ],
];

const basic = {
  type: 'basic',
  basic: [
    { key: 'username', value: 'user' },
    { key: 'password', value: 'pass' },
  ],
};
const AUTH: readonly (readonly [type: string, auth: object, assertion: string])[] = [
  ['noauth', { type: 'noauth' }, 'pm.expect(pm.response.json().headers.authorization).to.equal(undefined)'],
  ['basic', basic, `pm.expect(pm.response.json().headers.authorization).to.equal('Basic dXNlcjpwYXNz')`],
  [
    'bearer',
    { type: 'bearer', bearer: [{ key: 'token', value: 'abc' }] },
    `pm.expect(pm.response.json().headers.authorization).to.equal('Bearer abc')`,
  ],
  [
    'apikey header',
    {
      type: 'apikey',
      apikey: [
        { key: 'key', value: 'X-Key' },
        { key: 'value', value: 'k1' },
        { key: 'in', value: 'header' },
      ],
    },
    `pm.expect(pm.response.json().headers['x-key']).to.equal('k1')`,
  ],
  [
    'apikey query',
    {
      type: 'apikey',
      apikey: [
        { key: 'key', value: 'key' },
        { key: 'value', value: 'k2' },
        { key: 'in', value: 'query' },
      ],
    },
    `pm.expect(pm.response.json().query).to.include('key=k2')`,
  ],
  [
    'oauth1',
    {
      type: 'oauth1',
      oauth1: [
        { key: 'consumerKey', value: 'ck' },
        { key: 'consumerSecret', value: 'cs' },
        { key: 'signatureMethod', value: 'HMAC-SHA1' },
        { key: 'addParamsToHeader', value: true },
      ],
    },
    `pm.expect(pm.response.json().headers.authorization).to.match(/^OAuth .*oauth_signature=/)`,
  ],
  [
    'hawk',
    {
      type: 'hawk',
      hawk: [
        { key: 'authId', value: 'id' },
        { key: 'authKey', value: 'key' },
        { key: 'algorithm', value: 'sha256' },
      ],
    },
    `pm.expect(pm.response.json().headers.authorization).to.match(/^Hawk id=/)`,
  ],
  [
    'awsv4',
    {
      type: 'awsv4',
      awsv4: [
        { key: 'accessKey', value: 'AK' },
        { key: 'secretKey', value: 'SK' },
        { key: 'region', value: 'us-east-1' },
        { key: 'service', value: 's3' },
      ],
    },
    `pm.expect(pm.response.json().headers.authorization).to.match(/^AWS4-HMAC-SHA256 /)`,
  ],
];

/** The compatibility corpus seed: one collection per `pm` API group and per authorization type. */
export function buildCorpus(baseUrl: string): CorpusCase[] {
  const withBase = (value: object): object => ({
    ...value,
    variable: [...(value as { variable: object[] }).variable, { key: 'baseUrl', value: baseUrl }],
  });
  const groups = GROUPS.map(([group, request, tests, pre]) => ({
    id: group,
    group,
    collection: withBase(collection(group, request, tests, pre)),
  }));
  const auths = AUTH.map(([type, auth, assertion]) => ({
    id: `auth ${type}`,
    group: 'auth',
    collection: withBase(
      collection(`auth ${type}`, { path: '/echo', auth }, [ok, `pm.test('${type} header', () => { ${assertion}; });`]),
    ),
  }));
  const digest = {
    id: 'auth digest',
    group: 'auth',
    collection: withBase(
      collection(
        'auth digest',
        {
          path: '/digest',
          auth: {
            type: 'digest',
            digest: [
              { key: 'username', value: 'u' },
              { key: 'password', value: 'p' },
              { key: 'realm', value: 'corpus' },
              { key: 'algorithm', value: 'MD5' },
            ],
          },
        },
        [
          ok,
          "pm.test('digest header', () => pm.expect(pm.response.json().headers.authorization).to.match(/^Digest /));",
        ],
      ),
    ),
  };
  return [...groups, ...auths, digest];
}
