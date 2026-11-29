/** Every permission is denied except writing text to the clipboard, which Copy buttons need (architecture 14.2). */
const ALLOWED: ReadonlySet<string> = new Set(['clipboard-sanitized-write']);

export function isPermissionAllowed(permission: string): boolean {
  return ALLOWED.has(permission);
}
