import type { ElementKind, TemplateId } from './workspace.js';

export interface Template {
  readonly id: TemplateId;
  readonly label: string;
  readonly readme: string;
  readonly elements: readonly { readonly kind: ElementKind; readonly name: string }[];
}

/** The four starting points offered when a workspace is created. */
export const TEMPLATES: readonly Template[] = [
  {
    id: 'blank',
    label: 'Blank',
    readme: '# Welcome\n\nAn empty workspace. Add collections, environments and notes as you go.',
    elements: [],
  },
  {
    id: 'api-testing',
    label: 'API testing',
    readme: '# API testing\n\nA collection for requests with tests and an environment for the values they share.',
    elements: [
      { kind: 'collection', name: 'Tests' },
      { kind: 'environment', name: 'Local' },
    ],
  },
  {
    id: 'api-design',
    label: 'API design',
    readme: '# API design\n\nDescribe the API first: keep the specification and the examples here.',
    elements: [{ kind: 'collection', name: 'Specification' }],
  },
  {
    id: 'mock-first',
    label: 'Mock-first',
    readme: '# Mock-first\n\nStart from mock responses so clients can be built before the service exists.',
    elements: [
      { kind: 'collection', name: 'Examples' },
      { kind: 'environment', name: 'Mock' },
    ],
  },
];

/** The template with the id; ids come from the typed list, so an unknown one is a programming error. */
export function templateById(id: TemplateId): Template {
  const found = TEMPLATES.find((template) => template.id === id);
  if (found === undefined) throw new Error(`Unknown template ${id}`);
  return found;
}
