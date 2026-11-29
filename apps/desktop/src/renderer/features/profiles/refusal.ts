import type { Refusal } from './manage-api.js';

const seconds = (count: number): string => `${String(count)} second${count === 1 ? '' : 's'}`;

/** What the user is told when the password asked for before a sensitive change was not accepted. */
export function refusalMessage(refusal: Refusal): string {
  if (refusal.reason === 'unknown-profile') return 'This profile no longer exists.';
  const wait =
    refusal.retryAfterSeconds > 0
      ? ` Too many wrong passwords. Try again in ${seconds(refusal.retryAfterSeconds)}.`
      : '';
  return refusal.reason === 'delayed' ? wait.trim() : `Wrong password.${wait}`;
}
