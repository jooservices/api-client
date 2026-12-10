import { randomUUID } from 'node:crypto';
import { authorize, authorizeQuery, defaultAuthRegistry } from '@api-client/auth';
import {
  ProtocolRegistry,
  RequestPipeline,
  SendRequest,
  authorizeStage,
  policyStage,
  protectionStage,
  scopeStage,
  valueStage,
} from '@api-client/execution';
import { FileBodySinks } from '@api-client/execution/adapters';
import { ProxyPolicy, TlsMaterials } from '@api-client/network';
import { HttpAdapter } from '@api-client/protocols';
import type { FromExecutor, MessagePort, ToExecutor } from './messages.js';
import { RecordingJar } from './recording-jar.js';

/** The stages before the network, with the authorization of the types that are implemented. */
function createPipeline(): RequestPipeline {
  const registry = defaultAuthRegistry();
  return new RequestPipeline([
    scopeStage,
    valueStage,
    authorizeStage(
      (auth) => authorize(registry, auth, { now: new Date(), nonce: randomUUID() }),
      (auth) => authorizeQuery(registry, auth, { now: new Date(), nonce: randomUUID() }),
    ),
    protectionStage,
    policyStage,
  ]);
}

/** The executor process: runs requests sent by the main process and reports events and the result back. */
export function startWorker(port: MessagePort, bodyDirectory: string): SendRequest {
  const registry = new ProtocolRegistry();
  const jars = new Map<string, RecordingJar>();
  const certificates = new Map<string, TlsMaterials>();
  const proxies = new Map<string, ProxyPolicy>();
  registry.register(
    new HttpAdapter({
      jarFor: (context) => jars.get(context.requestId),
      tlsFor: (context) => certificates.get(context.requestId),
      proxyFor: (context) => proxies.get(context.requestId),
    }),
  );
  const sender = new SendRequest({ registry, sinks: new FileBodySinks(bodyDirectory), pipeline: createPipeline() });
  const post = (message: FromExecutor): void => {
    port.postMessage(message);
  };
  port.on('message', ({ data }) => {
    const message = data as ToExecutor;
    if (message.type === 'cancel') {
      sender.cancel(message.requestId);
      return;
    }
    const { requestId } = message.input;
    const jar = message.cookies === undefined ? undefined : new RecordingJar(message.cookies);
    if (jar !== undefined) jars.set(requestId, jar);
    if (message.tls !== undefined) certificates.set(requestId, new TlsMaterials(message.tls));
    if (message.proxy !== undefined) proxies.set(requestId, new ProxyPolicy(message.proxy));
    void sender
      .execute(message.input, (event) => {
        post({ type: 'event', requestId, event });
      })
      .then((result) => {
        jars.delete(requestId);
        certificates.delete(requestId);
        proxies.delete(requestId);
        if (jar !== undefined) post({ type: 'cookies', requestId, changes: jar.changes });
        post({ type: 'result', result });
      });
  });
  return sender;
}
