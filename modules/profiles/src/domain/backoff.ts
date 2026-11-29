/** Wrong passwords in a row before sign-in starts to be delayed. */
export const FREE_ATTEMPTS = 5;

const MAX_DELAY_SECONDS = 300;

/**
 * How long sign-in is refused after the given number of wrong passwords in a row: nothing for the first four, then
 * 2, 4, 8 ... seconds from the fifth, at most five minutes.
 */
export function backoffSeconds(failures: number): number {
  if (failures < FREE_ATTEMPTS) return 0;
  return Math.min(MAX_DELAY_SECONDS, 2 ** (failures - FREE_ATTEMPTS + 1));
}
