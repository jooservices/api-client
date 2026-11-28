export interface NewItem {
  readonly id: string;
  readonly label: string;
  readonly group: 'request' | 'element';
  readonly description: string;
  /** Items of later phases are listed but cannot be created yet. */
  readonly available: boolean;
}

const item = (id: string, label: string, group: NewItem['group'], description: string, available = false): NewItem => ({
  id,
  label,
  group,
  description,
  available,
});

/** What the New dialog offers: request types first, then the other element types (FR-REQ-01-1). */
export const NEW_ITEMS: readonly NewItem[] = [
  item('http', 'HTTP', 'request', 'Send a request to a web API and inspect the response.', true),
  item('graphql', 'GraphQL', 'request', 'Query a GraphQL API with variables and a schema.'),
  item('grpc', 'gRPC', 'request', 'Call a gRPC service with unary or streaming methods.'),
  item('websocket', 'WebSocket', 'request', 'Open a WebSocket connection and exchange messages.'),
  item('socketio', 'Socket.IO', 'request', 'Connect to a Socket.IO server and listen to events.'),
  item('mqtt', 'MQTT', 'request', 'Publish and subscribe to MQTT topics.'),
  item('kafka', 'Kafka', 'request', 'Produce and consume Kafka messages.'),
  item('mcp', 'MCP', 'request', 'Test an MCP server: tools, resources and prompts.'),
  item('data', 'Data', 'request', 'Query a data source with SQL.'),
  item('ai', 'AI', 'request', 'Deferred: AI requests are not part of this version.'),
  item('collection', 'Collection', 'element', 'Group requests, folders, scripts and variables.', true),
  item('environment', 'Environment', 'element', 'A set of variables for a target such as staging.'),
  item('specification', 'Specification', 'element', 'Design an API with OpenAPI or AsyncAPI.'),
  item('mock', 'Mock', 'element', 'Serve example responses from a local mock server.'),
  item('simulation', 'Simulation', 'element', 'Simulate an API with stateful scenarios.'),
  item('flow', 'Flow', 'element', 'Build a visual flow of requests and logic.'),
  item('dataset', 'Dataset', 'element', 'Keep tabular data to drive runs and requests.'),
  item('workspace', 'Workspace', 'element', 'A place that holds collections, environments and more.'),
];
