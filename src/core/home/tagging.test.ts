import { beforeAll, describe, expect, it } from 'vitest';
import {
  describeStep,
  invertSteps,
  planTagEdit,
  planTagOperation,
  runSteps,
  tagsOf,
  validateTag,
  type TagResource,
  type TagStep,
} from './tagging.js';
import { setLocale } from '../i18n.js';

beforeAll(() => setLocale('fr', false));

const web: TagResource = { id: 'app_1', kind: 'app', name: 'web', tags: ['env:prod', 'project:shop:prod'] };
const db: TagResource = { id: 'addon_1', kind: 'addon', name: 'db', tags: ['env:qa'] };
const bare: TagResource = { id: 'app_2', kind: 'app', name: 'bare', tags: [] };
const outline = (steps: TagStep[]) =>
  steps.map((step) => `${step.action === 'add' ? '+' : '-'}${step.tag}@${step.resource.name}`);

describe('bulk tagging', () => {
  it('validates tags', () => {
    expect(validateTag('env:prod')).toBeNull();
    expect(validateTag('  ')).toBe('Le tag est vide.');
    expect(validateTag('env: prod')).toBe('Un tag ne contient pas d’espace.');
    expect(validateTag('a/b')).toBe('Un tag ne contient ni /, ?, # ni %.');
    expect(validateTag('..')).toBe('Un tag ne peut pas être « . » ou « .. ».');
    expect(validateTag(' . ')).toBe('Un tag ne peut pas être « . » ou « .. ».');
    expect(validateTag('v1.2')).toBeNull();
    expect(validateTag('x'.repeat(101))).toBe('Un tag fait 100 caractères au plus.');
  });

  it('plans only what changes', () => {
    expect(outline(planTagOperation({ kind: 'add', tag: 'env:prod' }, [web, db, bare]))).toEqual([
      '+env:prod@db',
      '+env:prod@bare',
    ]);
    expect(outline(planTagOperation({ kind: 'remove', tag: 'env:prod' }, [web, db, bare]))).toEqual(['-env:prod@web']);
    expect(outline(planTagOperation({ kind: 'rename', from: 'env:qa', to: 'env:qua' }, [web, db, bare]))).toEqual([
      '-env:qa@db',
      '+env:qua@db',
    ]);
    expect(outline(planTagOperation({ kind: 'rename', from: 'env:prod', to: 'env:prod' }, [web]))).toEqual([]);
    expect(outline(planTagOperation({ kind: 'rename', from: 'env:prod', to: 'project:shop:prod' }, [web]))).toEqual([
      '-env:prod@web',
    ]);
  });

  it('inverts a plan most recent first, and gives the clever-tools commands', () => {
    const steps = planTagOperation({ kind: 'rename', from: 'env:qa', to: 'env:qua' }, [db]);
    expect(outline(invertSteps(steps))).toEqual(['-env:qua@db', '+env:qa@db']);
    expect(describeStep(steps[0])).toBe('clever tags remove addon_1 env:qa');
    const add = (tag: string) => describeStep(planTagOperation({ kind: 'add', tag }, [bare])[0]);
    expect(add('a')).toBe('clever tags add app_2 a');
    expect(add("it's(x)")).toBe(`clever tags add app_2 'it'\\''s(x)'`);
    // clever-tools would read it as an option.
    expect(add('-old')).toBe('clever tags add app_2 -- -old');
    expect(tagsOf([web, db, bare])).toEqual(['env:prod', 'env:qa', 'project:shop:prod']);
  });

  it('runs the steps, keeps going after a failure and reports progress', async () => {
    const steps = planTagOperation({ kind: 'add', tag: 'team:x' }, [web, db, bare]);
    const progress: number[] = [];
    const result = await runSteps(
      steps,
      async (step) => {
        if (step.resource.name === 'db') {
          throw new Error('boom');
        }
      },
      { onProgress: (done) => progress.push(done) },
    );
    expect(outline(result.done).sort()).toEqual(['+team:x@bare', '+team:x@web']);
    expect(result.failed.map((failure) => failure.step.resource.name)).toEqual(['db']);
    expect(result.failed[0].error).toContain('boom');
    expect(progress).toEqual([1, 2, 3]);
  });
});

describe('editing the tags of one resource', () => {
  it('removes what is gone and adds what is new, once each', () => {
    expect(outline(planTagEdit(web, ['env:prod', 'owner:team', ' owner:team ', '']))).toEqual([
      '-project:shop:prod@web',
      '+owner:team@web',
    ]);
  });

  it('plans nothing when the tags are the same, in any order', () => {
    expect(planTagEdit(web, ['project:shop:prod', 'env:prod'])).toEqual([]);
    expect(planTagEdit(bare, [])).toEqual([]);
  });
});
