/**
 * Bulk tag operations on applications and add-ons: a plan of one-tag-per-call
 * steps computed from the current tags (nothing is sent for a tag already
 * there, or already gone), run with a small concurrency, and invertible so a
 * toast can undo what was just applied. The dialogs show each step as the
 * `clever tags` command that does the same.
 */
import type { CcApiClient } from '@clevercloud/client/cc-api-client.js';
import { addTag, removeTag, type TagTarget } from '../../data/api.js';
import { t } from '../i18n.js';
import { shellQuote } from '../shell.js';

export type TagOperation =
  { kind: 'add'; tag: string } | { kind: 'remove'; tag: string } | { kind: 'rename'; from: string; to: string };

export interface TagResource {
  id: string;
  kind: 'app' | 'addon';
  name: string;
  tags: string[];
}

export interface TagStep {
  resource: TagResource;
  action: 'add' | 'remove';
  tag: string;
}

export interface RunResult<T> {
  done: T[];
  failed: Array<{ step: T; error: string }>;
}

export type TagRunResult = RunResult<TagStep>;

export type StepExecutor<T = TagStep> = (step: T) => Promise<void>;

export interface RunOptions {
  onProgress?: (done: number, total: number) => void;
  /** Turns an error into a message; defaults to the error's own message. */
  describe?: (error: unknown) => string;
}

const CONCURRENCY = 6;

/** A problem with the tag, in French, or null when it is usable. */
export function validateTag(tag: string): string | null {
  const trimmed = tag.trim();
  if (trimmed === '') {
    return t('tag.error.empty');
  }
  if (/\s/.test(trimmed)) {
    return t('tag.error.space');
  }
  if (/[/?#%]/.test(trimmed)) {
    return t('tag.error.chars');
  }
  if (trimmed === '.' || trimmed === '..') {
    // In the path of a request, these two point at the resource or above it, not at a tag.
    return t('tag.error.dots');
  }
  if (trimmed.length > 100) {
    return t('tag.error.length');
  }
  return null;
}

/** The steps that bring every resource to the wanted state; resources already there are skipped. */
export function planTagOperation(operation: TagOperation, resources: readonly TagResource[]): TagStep[] {
  const steps: TagStep[] = [];
  for (const resource of resources) {
    const has = (tag: string) => resource.tags.includes(tag);
    switch (operation.kind) {
      case 'add':
        if (!has(operation.tag)) {
          steps.push({ resource, action: 'add', tag: operation.tag });
        }
        break;
      case 'remove':
        if (has(operation.tag)) {
          steps.push({ resource, action: 'remove', tag: operation.tag });
        }
        break;
      case 'rename':
        if (has(operation.from) && operation.from !== operation.to) {
          steps.push({ resource, action: 'remove', tag: operation.from });
          if (!has(operation.to)) {
            steps.push({ resource, action: 'add', tag: operation.to });
          }
        }
        break;
    }
  }
  return steps;
}

/** The steps that undo `steps`, most recent first. */
/**
 * The steps that turn the tags of one resource into `next`, as the editor of
 * an application or add-on page sets them: removals, then additions, each tag
 * once, nothing for a tag kept.
 */
export function planTagEdit(resource: TagResource, next: readonly string[]): TagStep[] {
  const wanted = [...new Set(next.map((tag) => tag.trim()).filter((tag) => tag !== ''))];
  return [
    ...resource.tags
      .filter((tag) => !wanted.includes(tag))
      .map((tag): TagStep => ({ resource, action: 'remove', tag })),
    ...wanted.filter((tag) => !resource.tags.includes(tag)).map((tag): TagStep => ({ resource, action: 'add', tag })),
  ];
}

export function invertSteps(steps: readonly TagStep[]): TagStep[] {
  return [...steps].reverse().map((step) => ({ ...step, action: step.action === 'add' ? 'remove' : 'add' }));
}

/**
 * One step as a command to run. `clever tags` (since 5.6, experimental) finds the kind and the owner
 * of the resource from its id; a tag that starts with a dash goes after `--`, or it reads as an option.
 */
export function describeStep(step: TagStep): string {
  const separator = step.tag.startsWith('-') ? '-- ' : '';
  return `clever tags ${step.action} ${step.resource.id} ${separator}${shellQuote(step.tag)}`;
}

/** The tags used anywhere in an organisation, sorted: the suggestions of a tag field. */
export function tagsInUse(items: ReadonlyArray<{ customerTags: string[] }>): string[] {
  return [...new Set(items.flatMap((item) => item.customerTags))].sort((a, b) => a.localeCompare(b, 'fr'));
}

/** The tags present on at least one of the resources, sorted. */
export function tagsOf(resources: readonly TagResource[]): string[] {
  return [...new Set(resources.flatMap((resource) => resource.tags))].sort((a, b) => a.localeCompare(b, 'fr'));
}

export function apiExecutor(client: CcApiClient, ownerId: string): StepExecutor {
  return async (step) => {
    const target: TagTarget =
      step.resource.kind === 'app'
        ? { ownerId, applicationId: step.resource.id }
        : { ownerId, addonId: step.resource.id };
    if (step.action === 'add') {
      await addTag(client, target, step.tag);
    } else {
      await removeTag(client, target, step.tag);
    }
  };
}

/** Runs the steps with a small concurrency; a failure never stops the others. */
/** Runs the steps with a small concurrency; the bulk restart and stop reuse it with their own steps. */
export async function runSteps<T>(
  steps: readonly T[],
  execute: StepExecutor<T>,
  options: RunOptions = {},
): Promise<RunResult<T>> {
  const describe = options.describe ?? ((error: unknown) => (error instanceof Error ? error.message : String(error)));
  const result: RunResult<T> = { done: [], failed: [] };
  let next = 0;
  let completed = 0;
  const worker = async () => {
    while (next < steps.length) {
      const step = steps[next++];
      try {
        await execute(step);
        result.done.push(step);
      } catch (error) {
        result.failed.push({ step, error: describe(error) });
      } finally {
        completed += 1;
        options.onProgress?.(completed, steps.length);
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, steps.length) }, worker));
  return result;
}
