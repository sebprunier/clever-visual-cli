import { toNameEqualsValueString } from '@clevercloud/client/utils/environment-utils.js';

/** A variable name the platform accepts. */
export const ENV_NAME_PATTERN = /^[A-Za-z_][A-Za-z0-9_]*$/;

/**
 * A `.env` as `clever env` prints it: `NAME="value"` by name, a multi-line value on several
 * lines. The client's parser, behind Import and `clever env import`, reads it back unchanged
 * (#51): escaping `$`, a backtick, a backslash or a newline would leave the backslash in.
 */
export function toDotenv(variables: readonly { name: string; value: string }[]): string {
  return toNameEqualsValueString([...variables]);
}

/** Bullets in place of a hidden value, roughly as long as it, between 6 and 24. */
export function maskValue(value: string): string {
  return value.length === 0 ? '' : '•'.repeat(Math.min(Math.max(value.length, 6), 24));
}
