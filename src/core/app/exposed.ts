/**
 * The configuration an application exposes to the applications linked to it
 * (#49), `clever published-config`. Its API replaces the whole list, then
 * Clever Cloud redeploys the running applications linked to this one.
 */
import type { ApplicationSummary } from '../../data/api.js';
import type { Variable, VariableChanges } from '../addons/config-provider.js';
import { toDotenv } from '../env.js';
import { shellQuote } from '../shell.js';

export interface ExposedCli {
  command: string;
  /** How many commands the copy holds. */
  count: number;
  /** One import of the whole list rather than one command per change. */
  import: boolean;
}

/**
 * One change: `clever published-config set` or `rm`. Several: one `import` of the whole list
 * from a here-document, which writes once as the interface does; `set` and `rm` would each
 * redeploy the linked applications.
 */
export function exposedCommands(appId: string, changes: VariableChanges, after: readonly Variable[]): ExposedCli {
  const app = `--app ${appId}`;
  const set = [...changes.added, ...changes.changed];
  if (set.length + changes.removed.length === 1) {
    const command =
      set.length === 1
        ? `clever published-config set ${set[0].name} ${shellQuote(set[0].value)} ${app}`
        : `clever published-config rm ${changes.removed[0]} ${app}`;
    return { command, count: 1, import: false };
  }
  const content = toDotenv(after);
  const lines = new Set(content.split('\n'));
  let end = 'EOF';
  while (lines.has(end)) {
    end = `${end}_`;
  }
  // A quoted delimiter: the shell takes the lines as they are, `$` and backslashes included.
  const command = [`clever published-config import ${app} <<'${end}'`, ...(content === '' ? [] : [content]), end].join(
    '\n',
  );
  return { command, count: 1, import: true };
}

/** Applications Clever Cloud redeploys after a write: those meant to run; a stopped one stays stopped. */
export function isRedeployed(app: Pick<ApplicationSummary, 'state'>): boolean {
  return app.state === 'SHOULD_BE_UP' || app.state === 'WANTS_TO_BE_UP';
}
