import { createBridge } from '@api-client/ipc';
import { contextBridge, ipcRenderer } from 'electron';
import { channels } from '../shared/channels.js';

contextBridge.exposeInMainWorld(
  'apiClient',
  createBridge(
    channels,
    (channel, request) => ipcRenderer.invoke('ipc', channel, request) as ReturnType<ReturnType<typeof createBridge>>,
  ),
);
