/** Content Security Policy of the application window: only its own files, no inline script, no network. */
export function contentSecurityPolicy(devServer: boolean): string {
  const connect = devServer ? "'self' ws://localhost:* http://localhost:*" : "'none'";
  return [
    "default-src 'none'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    'media-src blob:',
    'object-src blob:',
    "worker-src 'self'",
    "font-src 'self'",
    `connect-src ${connect}`,
    "base-uri 'none'",
    "form-action 'none'",
    "frame-ancestors 'none'",
  ].join('; ');
}
