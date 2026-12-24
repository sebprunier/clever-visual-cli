import { describe, expect, it } from 'vitest';
import { variableChanges } from '../addons/config-provider.js';
import { parseEnvFile } from '../../data/api.js';
import { exposedCommands, isRedeployed } from './exposed.js';

const before = [
  { name: 'SERVICE_URL', value: 'https://api.example.com' },
  { name: 'TIMEOUT', value: '30' },
];

function commands(after: { name: string; value: string }[]) {
  return exposedCommands('app_1', variableChanges(before, after), after);
}

describe('the commands of the exposed configuration', () => {
  it('give set or rm for one change', () => {
    expect(commands([...before, { name: 'TOKEN', value: "it's" }])).toEqual({
      command: `clever published-config set TOKEN 'it'\\''s' --app app_1`,
      count: 1,
      import: false,
    });
    expect(commands([before[0]]).command).toBe('clever published-config rm TIMEOUT --app app_1');
  });

  it('give one import of the whole list for several changes', () => {
    const after = [
      { name: 'SERVICE_URL', value: 'https://v2.example.com' },
      { name: 'TOKEN', value: 'a$b' },
    ];
    const cli = commands(after);
    expect(cli.import).toBe(true);
    const lines = cli.command.split('\n');
    expect(lines[0]).toBe(`clever published-config import --app app_1 <<'EOF'`);
    expect(lines.at(-1)).toBe('EOF');
    // What the here-document holds reads back as the list, `$` included.
    expect(parseEnvFile(lines.slice(1, -1).join('\n'))).toEqual({ variables: after, errors: [] });
  });

  it('import an empty list when everything goes', () => {
    expect(commands([]).command).toBe(`clever published-config import --app app_1 <<'EOF'\nEOF`);
  });

  it('pick a delimiter no line of the list uses', () => {
    const after = [
      { name: 'A', value: 'x\nEOF\ny' },
      { name: 'B', value: '1' },
    ];
    const lines = exposedCommands('app_1', variableChanges([], after), after).command.split('\n');
    expect(lines[0]).toBe(`clever published-config import --app app_1 <<'EOF_'`);
    expect(lines.at(-1)).toBe('EOF_');
    expect(lines.filter((line) => line === 'EOF_')).toHaveLength(1);
    expect(parseEnvFile(lines.slice(1, -1).join('\n')).variables).toEqual(after);
  });

  it('redeploy the applications meant to run only', () => {
    expect(isRedeployed({ state: 'SHOULD_BE_UP' })).toBe(true);
    expect(isRedeployed({ state: 'WANTS_TO_BE_UP' })).toBe(true);
    expect(isRedeployed({ state: 'SHOULD_BE_DOWN' })).toBe(false);
    expect(isRedeployed({ state: 'MODERATED' })).toBe(false);
  });
});
