import { ProtocolRegistry, SendRequest } from '@api-client/execution';
import { FileBodySinks } from '@api-client/execution/adapters';
import { MemoryCookieJar } from '@api-client/network';
import { HttpAdapter } from '@api-client/protocols';
import type { FromExecutor, MessagePort, ToExecutor } from './messages.js';

/** The executor process: runs requests sent by the main process and reports events and the result back. */
export function startWorker(port: MessagePort, bodyDirectory: string): SendRequest {
  const registry = new ProtocolRegistry();
  registry.register(new HttpAdapter({ jar: new MemoryCookieJar() }));
  const sender = new SendRequest({ registry, sinks: new FileBodySinks(bodyDirectory) });
  const post = (message: FromExecutor): void => {
    port.postMessage(message);
  };
  port.on('message', ({ data }) => {
    const message = data as ToExecutor;
    if (message.type === 'cancel') {
      sender.cancel(message.requestId);
      return;
    }
    void sender
      .execute(message.input, (event) => {
        post({ type: 'event', requestId: message.input.requestId, event });
      })
      .then((result) => {
        post({ type: 'result', result });
      });
  });
  return sender;
}
