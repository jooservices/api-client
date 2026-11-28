import { createBridge } from '@api-client/ipc';
import { contextBridge, ipcRenderer } from 'electron';
import { CLOSE_REQUESTED_EVENT, channels } from '../shared/channels.js';

type Invoke = ReturnType<typeof createBridge>;

const invoke = createBridge(
  channels,
  (channel, request) => ipcRenderer.invoke('ipc', channel, request) as ReturnType<Invoke>,
);

contextBridge.exposeInMainWorld('apiClient', {
  invoke,
  /** Calls back when the main process asks what to do about a close; returns the function that stops listening. */
  onCloseRequested: (listener: () => void): (() => void) => {
    const handler = (): void => {
      listener();
    };
    ipcRenderer.on(CLOSE_REQUESTED_EVENT, handler);
    return () => ipcRenderer.removeListener(CLOSE_REQUESTED_EVENT, handler);
  },
});
