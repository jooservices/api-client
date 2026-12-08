import { createBridge } from '@api-client/ipc';
import { contextBridge, ipcRenderer } from 'electron';
import { APPEARANCE_CHANGED_EVENT, CLOSE_REQUESTED_EVENT, channels } from '../shared/channels.js';
import { EXECUTION_EVENT } from '../shared/execution-channels.js';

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
  /** Calls back with the appearance of the operating system when it changes; returns the function that stops listening. */
  onAppearanceChanged: (listener: (appearance: unknown) => void): (() => void) => {
    const handler = (_event: unknown, appearance: unknown): void => {
      listener(appearance);
    };
    ipcRenderer.on(APPEARANCE_CHANGED_EVENT, handler);
    return () => ipcRenderer.removeListener(APPEARANCE_CHANGED_EVENT, handler);
  },
  /** Calls back with the progress events of requests; returns the function that stops listening. */
  onExecutionEvent: (listener: (message: unknown) => void): (() => void) => {
    const handler = (_event: unknown, message: unknown): void => {
      listener(message);
    };
    ipcRenderer.on(EXECUTION_EVENT, handler);
    return () => ipcRenderer.removeListener(EXECUTION_EVENT, handler);
  },
});
