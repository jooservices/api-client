import '@api-client/ui/tokens.css';
import { createRoot } from 'react-dom/client';
import { App, type Bridge } from './app.js';
import { createBrowserEngine } from './features/response/browser-engine.js';

declare global {
  interface Window {
    apiClient: Bridge;
  }
}

const root = document.getElementById('root');
if (root !== null) createRoot(root).render(<App bridge={window.apiClient} engine={createBrowserEngine()} />);
