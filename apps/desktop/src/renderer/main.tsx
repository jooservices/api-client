import '@api-client/ui/tokens.css';
import { createRoot } from 'react-dom/client';
import { App } from './app.js';

declare global {
  interface Window {
    apiClient: Parameters<typeof App>[0]['invoke'];
  }
}

const root = document.getElementById('root');
if (root !== null) createRoot(root).render(<App invoke={window.apiClient} />);
