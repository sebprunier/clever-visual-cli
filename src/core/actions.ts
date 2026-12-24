/**
 * The actions of the "visual CLI": each one mirrors a clever-tools command,
 * declares the fields of its form, renders the equivalent command line from
 * the current values, and runs against the API.
 */
import type { CcApiClient } from '@clevercloud/client/cc-api-client.js';
import * as api from '../data/api.js';
import type { AddonSummary, Application, ApplicationSummary, OrganisationSummary } from '../data/api.js';
import { BUCKET_NAME_PATTERN, createBucketCurl } from './addons/cellar.js';
import { operatorKind } from './addons/operator.js';
import { archiveCurl, confirmsName } from './danger-zone.js';
import { branchCurl, deploymentSource } from './deployment-source.js';
import { ENV_NAME_PATTERN } from './env.js';
import type { AppLinks } from './home/grouping.js';
import { t, type MessageKey } from './i18n.js';
import type { SearchOption } from './option-search.js';
import type { AddonTab, AppTab } from './router.js';
import { shellQuote } from './shell.js';
import { isSyncAddon } from './sync/sync-addon.js';

/** `search`: one choice among many, found by typing (#48); nothing is chosen at first. */
export type FieldType = 'text' | 'number' | 'select' | 'search' | 'textarea' | 'checkbox';

/** An option of a list; a `search` field also shows its logo, detail and tags. */
export type FieldOption = SearchOption;

export interface ActionField {
  name: string;
  label: string;
  type: FieldType;
  required?: boolean;
  placeholder?: string;
  help?: string;
  options?: FieldOption[];
  default?: ActionValue;
  min?: number;
  max?: number;
  rows?: number;
  mono?: boolean;
  pattern?: RegExp;
  patternHelp?: string;
}

export type ActionValue = string | number | boolean;
export type ActionValues = Record<string, ActionValue>;

export interface ActionContext {
  client: CcApiClient;
  ownerId: string;
  /** The application of the page; empty on an add-on page. */
  appId: string;
  /** The full application when the page has loaded it; prefills and option lists come from it. */
  app: Application | null;
  /** Its organisation, for the add-ons and applications one can link it to. */
  orga?: OrganisationSummary | null;
  /** What the application is linked to, as far as this browser knows: not offered for a link again. */
  links?: AppLinks | null;
  /** On an add-on page, the add-on the `addon` actions apply to. */
  addon?: AddonSummary | null;
  /** On an add-on page, the applications linked to it, as far as this browser knows. */
  linkedApps?: readonly ApplicationSummary[];
  /** On an operator's page, the name of the application it runs on, once known. */
  operatorEntrypoint?: string | null;
}

export interface ActionResult {
  message: string;
  navigateTo?: AppTab;
  /** Reload the application data (page, tabs, summary) after the action. */
  refresh?: boolean;
  /** The application's own variables changed: they wait for its next deployment. */
  envChanged?: boolean;
  /** The deployment the action started: its logs are followed, as `clever restart` does (#13). */
  deploymentId?: string;
  /** The deployment the action cancelled: its logs, when open, stay on screen to tell how it ended (#33). */
  cancelledDeploymentId?: string;
  /** A next step offered in the notification: the action it opens, and its button. */
  followUp?: { actionId: string; label: string };
  /** On an add-on page, the tab to open next, with its query parameters (the new bucket, #29). */
  addonTab?: AddonTab;
  params?: Record<string, string | null>;
  /** The resource the action deleted: the page goes, and so do its traces in this browser (#31). */
  deleted?: { kind: 'app' | 'addon'; id: string };
}

export interface ActionDefinition {
  id: string;
  /** What the action applies to: the application of the page (default) or the add-on. */
  target?: 'app' | 'addon';
  /** For an add-on action, the providers it is offered for; every add-on when absent. */
  providers?: readonly string[];
  /** For an application action, whether it applies to this application once loaded; always when absent. */
  appliesTo?: (app: Application) => boolean;
  /** Message key of the title. */
  title: MessageKey;
  /** Message key of the description. */
  description?: MessageKey;
  /** What goes with it, listed in the dialog of a deletion. */
  consequences?: (ctx: ActionContext) => string[];
  /** Destructive or disruptive: the submit button turns red and asks for confirmation wording. */
  danger?: boolean;
  /** Message key of the submit button. */
  submitLabel?: MessageKey;
  /** The bare command, shown in the palette. */
  cliHint: string;
  keywords?: string[];
  fields: (ctx: ActionContext, prefill: ActionValues) => ActionField[];
  cli: (ctx: ActionContext, values: ActionValues) => string;
  /** A line under the fields once they are filled in, read from the API: what a linked application exposes (#49). */
  preview?: (ctx: ActionContext, values: ActionValues) => Promise<string> | null;
  /** False while running would change nothing: the submit button stays disabled. */
  ready?: (ctx: ActionContext, values: ActionValues) => boolean;
  run: (ctx: ActionContext, values: ActionValues) => Promise<ActionResult>;
}

export const ACTIONS: ActionDefinition[] = [
  {
    id: 'restart',
    cliHint: 'clever restart',
    title: 'action.restart.title',
    description: 'action.restart.description',
    submitLabel: 'action.restart.title',
    keywords: ['restart', 'redeploy', 'redéployer', 'redémarrer'],
    fields: (ctx) => [
      {
        name: 'commit',
        label: t('action.restart.commit'),
        type: 'text',
        placeholder: ctx.app?.commitId
          ? t('action.restart.lastDeployed', { commit: ctx.app.commitId.slice(0, 8) })
          : t('action.restart.lastCommit'),
        mono: true,
        pattern: /^[0-9a-f]{7,40}$/i,
        patternHelp: t('action.restart.commitHelp'),
      },
      { name: 'withoutCache', label: t('action.restart.withoutCache'), type: 'checkbox', default: false },
    ],
    cli: (ctx, v) =>
      `clever restart ${appFlag(ctx)}${str(v.commit) ? ` --commit ${str(v.commit)}` : ''}${v.withoutCache ? ' --without-cache' : ''}`,
    run: async (ctx, v) => {
      const { deploymentId } = await api.redeployApplication(ctx.client, ctx.ownerId, ctx.appId, {
        commit: str(v.commit) || undefined,
        useCache: !v.withoutCache,
      });
      return {
        message: t('action.restart.done', { id: deploymentId.slice(0, 19) }),
        navigateTo: 'logs',
        refresh: true,
        deploymentId,
      };
    },
  },
  {
    id: 'stop',
    cliHint: 'clever stop',
    title: 'action.stop.title',
    description: 'action.stop.description',
    danger: true,
    submitLabel: 'action.stop.submit',
    keywords: ['stop', 'undeploy', 'arrêter'],
    fields: () => [],
    cli: (ctx) => `clever stop ${appFlag(ctx)}`,
    run: async (ctx) => {
      await api.undeployApplication(ctx.client, ctx.ownerId, ctx.appId);
      return { message: t('action.stop.done'), navigateTo: 'deployments', refresh: true };
    },
  },
  {
    id: 'cancel-deploy',
    cliHint: 'clever cancel-deploy',
    title: 'action.cancel.title',
    danger: true,
    submitLabel: 'action.cancel.submit',
    keywords: ['cancel', 'annuler'],
    fields: () => [
      {
        name: 'deploymentId',
        label: t('action.cancel.deployment'),
        type: 'text',
        placeholder: t('action.cancel.placeholder'),
        mono: true,
      },
    ],
    cli: (ctx) => `clever cancel-deploy ${appFlag(ctx)}`,
    run: async (ctx, v) => {
      let deploymentId = str(v.deploymentId);
      if (deploymentId === '') {
        const deployments = await api.fetchDeployments(ctx.client, ctx.ownerId, ctx.appId, 10);
        const running = deployments.find((d) => d.state === 'WORK_IN_PROGRESS' || d.state === 'TASK_IN_PROGRESS');
        if (running == null) {
          throw new Error(t('action.cancel.none'));
        }
        deploymentId = running.id;
      }
      await api.cancelDeployment(ctx.client, ctx.ownerId, ctx.appId, deploymentId);
      return {
        message: t('action.cancel.done'),
        navigateTo: 'deployments',
        refresh: true,
        cancelledDeploymentId: deploymentId,
      };
    },
  },
  {
    id: 'scale',
    cliHint: 'clever scale',
    title: 'action.scale.title',
    description: 'action.scale.description',
    submitLabel: 'common.apply',
    keywords: ['scale', 'instances', 'flavor', 'taille', 'size'],
    fields: (ctx) => {
      const instance = ctx.app?.instance;
      const flavors = (instance?.flavors ?? [])
        .filter((flavor) => flavor.isAvailable)
        .map((flavor) => ({
          value: flavor.name,
          label: `${flavor.name} · ${flavor.cpus} CPU, ${flavor.memory.formatted}`,
        }));
      return [
        {
          name: 'minInstances',
          label: t('action.scale.minInstances'),
          type: 'number',
          required: true,
          min: 1,
          max: instance?.maxAllowedInstances ?? 40,
          default: instance?.minInstances ?? 1,
        },
        {
          name: 'maxInstances',
          label: t('action.scale.maxInstances'),
          type: 'number',
          required: true,
          min: 1,
          max: instance?.maxAllowedInstances ?? 40,
          default: instance?.maxInstances ?? 1,
        },
        {
          name: 'minFlavor',
          label: t('action.scale.minFlavor'),
          type: 'select',
          required: true,
          options: flavors,
          default: instance?.minFlavor.name,
        },
        {
          name: 'maxFlavor',
          label: t('action.scale.maxFlavor'),
          type: 'select',
          required: true,
          options: flavors,
          default: instance?.maxFlavor.name,
        },
        {
          name: 'buildFlavor',
          label: t('action.scale.buildFlavor'),
          type: 'select',
          required: true,
          options: [{ value: BUILD_DISABLED, label: t('action.scale.buildDisabled') }, ...flavors],
          default: currentBuildFlavor(ctx),
          help: t('action.scale.buildHelp'),
        },
      ];
    },
    cli: (ctx, v) =>
      `clever scale ${appFlag(ctx)} --min-instances ${num(v.minInstances)} --max-instances ${num(v.maxInstances)} --min-flavor ${str(v.minFlavor)} --max-flavor ${str(v.maxFlavor)}${
        str(v.buildFlavor) !== '' && str(v.buildFlavor) !== currentBuildFlavor(ctx)
          ? ` --build-flavor ${str(v.buildFlavor)}`
          : ''
      }`,
    run: async (ctx, v) => {
      const minInstances = num(v.minInstances);
      const maxInstances = num(v.maxInstances);
      if (minInstances > maxInstances) {
        throw new Error(t('action.scale.instancesOrder'));
      }
      const flavors = ctx.app?.instance.flavors ?? [];
      const rank = (name: string) => flavors.findIndex((flavor) => flavor.name === name);
      if (rank(str(v.minFlavor)) > rank(str(v.maxFlavor))) {
        throw new Error(t('action.scale.flavorOrder'));
      }
      const buildFlavor = str(v.buildFlavor);
      const buildPatch =
        buildFlavor === '' || buildFlavor === currentBuildFlavor(ctx)
          ? {}
          : buildFlavor === BUILD_DISABLED
            ? { hasSeparatedBuild: false }
            : { hasSeparatedBuild: true, buildFlavor };
      await api.updateApplication(ctx.client, ctx.ownerId, ctx.appId, {
        minInstances,
        maxInstances,
        minFlavor: str(v.minFlavor),
        maxFlavor: str(v.maxFlavor),
        ...buildPatch,
      });
      return { message: t('action.scale.done'), refresh: true };
    },
  },
  {
    id: 'config-update',
    cliHint: 'clever config update',
    title: 'action.config.title',
    description: 'action.config.description',
    submitLabel: 'common.apply',
    keywords: ['config', 'options', 'sticky', 'https', 'zero downtime', 'cancel on push', 'sessions'],
    fields: (ctx) =>
      CONFIG_OPTIONS.map((option): ActionField => ({
        name: option.field,
        label: t(option.label),
        type: 'checkbox',
        default: ctx.app?.[option.field] ?? false,
      })),
    cli: (ctx, v) => {
      const flags = changedOptions(ctx, v).map(
        ({ option, enabled }) => ` --${enabled ? 'enable' : 'disable'}-${option.cli}`,
      );
      return `clever config update ${appFlag(ctx)}${flags.join('')}`;
    },
    run: async (ctx, v) => {
      const changes = changedOptions(ctx, v);
      if (changes.length === 0) {
        throw new Error(t('action.config.nothing'));
      }
      await api.updateApplication(
        ctx.client,
        ctx.ownerId,
        ctx.appId,
        Object.fromEntries(changes.map(({ option, enabled }) => [option.field, enabled])),
      );
      return { message: t('action.config.done', { count: changes.length }), refresh: true };
    },
  },
  {
    id: 'rename',
    cliHint: 'clever config set name',
    title: 'action.rename.title',
    submitLabel: 'action.rename.submit',
    keywords: ['rename', 'name', 'renommer', 'nom'],
    fields: (ctx) => [nameField(appName(ctx))],
    ready: (ctx, v) => isNewName(appName(ctx), v),
    cli: (ctx, v) => `clever config set name ${shellQuote(str(v.name))} ${appFlag(ctx)}`,
    run: async (ctx, v) => {
      const name = str(v.name);
      await api.updateApplication(ctx.client, ctx.ownerId, ctx.appId, { name });
      return { message: t('action.rename.done', { name }), refresh: true };
    },
  },
  {
    id: 'addon-rename',
    target: 'addon',
    cliHint: 'clever addon rename',
    title: 'action.rename.addonTitle',
    submitLabel: 'action.rename.submit',
    keywords: ['rename', 'name', 'renommer', 'nom', 'addon', 'add-on'],
    fields: (ctx) => [nameField(ctx.addon?.name ?? '')],
    ready: (ctx, v) => isNewName(ctx.addon?.name ?? '', v),
    cli: (ctx, v) => `clever addon rename ${ctx.addon?.id ?? ''} ${shellQuote(str(v.name))} --org ${ctx.ownerId}`,
    run: async (ctx, v) => {
      const addon = ctx.addon;
      if (addon == null) {
        throw new Error(t('addon.unknown'));
      }
      if (isSyncAddon(ctx.ownerId, addon)) {
        throw new Error(t('action.rename.syncAddon'));
      }
      const name = str(v.name);
      await api.renameAddon(ctx.client, ctx.ownerId, addon.id, name);
      return { message: t('action.rename.done', { name }), refresh: true };
    },
  },
  {
    id: 'cellar-bucket-create',
    target: 'addon',
    providers: ['cellar-addon'],
    cliHint: 'clever curl -X POST …/buckets',
    title: 'action.bucketCreate.title',
    description: 'action.bucketCreate.description',
    submitLabel: 'action.bucketCreate.submit',
    keywords: ['bucket', 'cellar', 's3', 'create', 'new', 'créer', 'nouveau'],
    fields: () => [
      {
        name: 'name',
        label: t('action.bucketCreate.name'),
        type: 'text',
        required: true,
        mono: true,
        pattern: BUCKET_NAME_PATTERN,
        placeholder: 'my-bucket',
        patternHelp: t('action.bucketCreate.nameHelp'),
      },
      {
        name: 'versioning',
        label: t('action.bucketCreate.versioning'),
        type: 'checkbox',
        default: false,
        help: t('action.bucketCreate.versioningHelp'),
      },
    ],
    cli: (ctx, v) => createBucketCurl(ctx.ownerId, ctx.addon?.realId ?? '', str(v.name), v.versioning === true),
    run: async (ctx, v) => {
      const addon = ctx.addon;
      if (addon == null) {
        throw new Error(t('addon.unknown'));
      }
      const name = str(v.name);
      try {
        await api.createCellarBucket(ctx.client, ctx.ownerId, addon.realId, name, v.versioning === true);
      } catch (error) {
        const refusal = api.bucketCreationRefusal(error);
        throw refusal == null ? error : new Error(t(BUCKET_REFUSALS[refusal]));
      }
      return {
        message: t('action.bucketCreate.done', { name }),
        refresh: true,
        addonTab: 'buckets',
        params: { bucket: name, prefix: null },
      };
    },
  },
  {
    id: 'branch',
    appliesTo: (app) => deploymentSource(app).kind === 'github',
    cliHint: 'clever curl -X PUT …/branch',
    title: 'action.branch.title',
    description: 'action.branch.description',
    submitLabel: 'common.apply',
    keywords: ['branch', 'branche', 'github', 'git', 'deploy', 'déployer'],
    fields: (ctx) => {
      const current = ctx.app?.branch ?? '';
      const branches = ctx.app?.branches ?? [];
      return [
        branches.length === 0
          ? {
              name: 'branch',
              label: t('action.branch.branch'),
              type: 'text',
              required: true,
              mono: true,
              default: current,
            }
          : {
              name: 'branch',
              label: t('action.branch.branch'),
              type: 'select',
              required: true,
              mono: true,
              options: branches.map((branch) => ({ value: branch, label: branch })),
              default: current,
            },
      ];
    },
    ready: (ctx, v) => str(v.branch) !== '' && str(v.branch) !== (ctx.app?.branch ?? ''),
    cli: (ctx, v) => branchCurl(ctx.ownerId, ctx.appId, str(v.branch)),
    run: async (ctx, v) => {
      if (ctx.app != null && deploymentSource(ctx.app).kind !== 'github') {
        throw new Error(t('action.branch.notGithub'));
      }
      const branch = str(v.branch);
      await api.setApplicationBranch(ctx.client, ctx.ownerId, ctx.appId, branch);
      // The change deploys nothing by itself (checked on a test app): the next deployment takes the branch.
      return {
        message: t('action.branch.done', { branch }),
        refresh: true,
        followUp: { actionId: 'restart', label: t('action.restart.title') },
      };
    },
  },
  {
    id: 'archive',
    appliesTo: (app) => !app.isArchived,
    cliHint: 'clever curl -X PUT …/applications/<id>',
    title: 'action.archive.title',
    description: 'action.archive.description',
    submitLabel: 'action.archive.submit',
    keywords: ['archive', 'archiver', 'hide', 'masquer', 'danger'],
    fields: () => [],
    cli: (ctx) => archiveCurl(ctx.ownerId, ctx.appId, true),
    run: async (ctx) => {
      await api.archiveApplication(ctx.client, ctx.ownerId, ctx.appId, true);
      return { message: t('action.archive.done', { name: appName(ctx) }), refresh: true };
    },
  },
  {
    id: 'unarchive',
    appliesTo: (app) => app.isArchived,
    cliHint: 'clever curl -X PUT …/applications/<id>',
    title: 'action.unarchive.title',
    description: 'action.unarchive.description',
    submitLabel: 'action.unarchive.submit',
    keywords: ['unarchive', 'désarchiver', 'restore', 'restaurer', 'archive'],
    fields: () => [],
    cli: (ctx) => archiveCurl(ctx.ownerId, ctx.appId, false),
    run: async (ctx) => {
      await api.archiveApplication(ctx.client, ctx.ownerId, ctx.appId, false);
      return { message: t('action.unarchive.done', { name: appName(ctx) }), refresh: true };
    },
  },
  {
    id: 'delete',
    cliHint: 'clever delete',
    title: 'action.delete.title',
    description: 'action.delete.description',
    danger: true,
    submitLabel: 'action.delete.submit',
    keywords: ['delete', 'remove', 'destroy', 'supprimer', 'danger'],
    consequences: () => [t('action.delete.appRepository'), t('action.delete.appDomains'), t('action.delete.appAddons')],
    fields: (ctx) => [confirmField(appName(ctx))],
    ready: (ctx, v) => confirmsName(str(v.confirm), appName(ctx)),
    cli: (ctx) => `clever delete ${appFlag(ctx)}`,
    run: async (ctx, v) => {
      const name = appName(ctx);
      if (!confirmsName(str(v.confirm), name)) {
        throw new Error(t('action.delete.mismatch'));
      }
      await api.deleteApplication(ctx.client, ctx.ownerId, ctx.appId);
      return { message: t('action.delete.done', { name }), refresh: true, deleted: { kind: 'app', id: ctx.appId } };
    },
  },
  {
    id: 'addon-delete',
    target: 'addon',
    cliHint: 'clever addon delete',
    title: 'action.addonDelete.title',
    description: 'action.delete.description',
    danger: true,
    submitLabel: 'action.delete.submit',
    keywords: ['delete', 'remove', 'destroy', 'supprimer', 'addon', 'add-on', 'danger'],
    consequences: (ctx) => addonDeletionConsequences(ctx),
    fields: (ctx) => [confirmField(ctx.addon?.name ?? '')],
    ready: (ctx, v) => confirmsName(str(v.confirm), ctx.addon?.name ?? ''),
    cli: (ctx) => `clever addon delete ${ctx.addon?.id ?? ''} --org ${ctx.ownerId}`,
    run: async (ctx, v) => {
      const addon = ctx.addon;
      if (addon == null) {
        throw new Error(t('addon.unknown'));
      }
      if (!confirmsName(str(v.confirm), addon.name)) {
        throw new Error(t('action.delete.mismatch'));
      }
      await api.deleteAddon(ctx.client, ctx.ownerId, addon.id);
      return {
        message: t('action.delete.done', { name: addon.name }),
        refresh: true,
        deleted: { kind: 'addon', id: addon.id },
      };
    },
  },
  {
    id: 'link-addon',
    cliHint: 'clever service link-addon',
    title: 'action.linkAddon.title',
    description: 'action.link.description',
    submitLabel: 'action.link.submit',
    keywords: ['link', 'lier', 'addon', 'add-on', 'service', 'dependency', 'dépendance'],
    fields: (ctx, prefill) => {
      const linked = new Set([...str(prefill.exclude).split(','), ...(ctx.links?.addonIds ?? [])]);
      const addons = (ctx.orga?.addons ?? [])
        .filter((addon) => !linked.has(addon.id))
        .sort((a, b) => a.name.localeCompare(b.name, 'fr'));
      return [
        {
          name: 'addonId',
          label: t('action.linkAddon.addon'),
          type: 'search',
          required: true,
          placeholder: t('action.linkAddon.search'),
          options: addons.map((addon) => ({
            value: addon.id,
            label: addon.name,
            logo: addon.logoUrl,
            detail: addon.providerId,
            tags: addon.customerTags,
            keywords: [addon.id, addon.realId],
          })),
        },
      ];
    },
    cli: (ctx, v) => `clever service link-addon ${str(v.addonId) || '<addon_id>'} ${appFlag(ctx)}`,
    ready: (_ctx, v) => str(v.addonId) !== '',
    run: async (ctx, v) => {
      await api.linkAddon(ctx.client, ctx.ownerId, ctx.appId, str(v.addonId));
      return { message: t('action.link.done'), navigateTo: 'dependencies', refresh: true };
    },
  },
  {
    id: 'unlink-addon',
    cliHint: 'clever service unlink-addon',
    title: 'action.unlinkAddon.title',
    description: 'action.unlink.description',
    submitLabel: 'action.unlink.submit',
    danger: true,
    keywords: ['unlink', 'délier', 'addon', 'add-on', 'service'],
    fields: (ctx, prefill) => [
      {
        name: 'addonId',
        label: t('action.linkAddon.addon'),
        type: 'select',
        required: true,
        options: (ctx.orga?.addons ?? [])
          .filter((addon) => addon.id === str(prefill.addonId))
          .map((addon) => ({ value: addon.id, label: `${addon.name} · ${addon.providerId}` })),
      },
    ],
    cli: (ctx, v) => `clever service unlink-addon ${str(v.addonId)} ${appFlag(ctx)}`,
    run: async (ctx, v) => {
      await api.unlinkAddon(ctx.client, ctx.ownerId, ctx.appId, str(v.addonId));
      return { message: t('action.unlink.done'), navigateTo: 'dependencies', refresh: true };
    },
  },
  {
    id: 'link-app',
    cliHint: 'clever service link-app',
    title: 'action.linkApp.title',
    description: 'action.link.description',
    submitLabel: 'action.link.submit',
    keywords: ['link', 'lier', 'application', 'service', 'dependency', 'dépendance'],
    fields: (ctx, prefill) => {
      const linked = new Set([...str(prefill.exclude).split(','), ...(ctx.links?.applicationIds ?? [])]);
      const apps = (ctx.orga?.applications ?? [])
        .filter((app) => !app.isArchived && app.id !== ctx.appId && !linked.has(app.id))
        .sort((a, b) => a.name.localeCompare(b.name, 'fr'));
      return [
        {
          name: 'targetAppId',
          label: t('action.linkApp.app'),
          type: 'search',
          required: true,
          placeholder: t('action.linkApp.search'),
          options: apps.map((app) => ({
            value: app.id,
            label: app.name,
            logo: app.variantLogoUrl,
            detail: app.variantName,
            tags: app.customerTags,
            keywords: [app.id],
          })),
        },
      ];
    },
    cli: (ctx, v) => `clever service link-app ${str(v.targetAppId) || '<app_id>'} ${appFlag(ctx)}`,
    preview: (ctx, v) => {
      const targetId = str(v.targetAppId);
      if (targetId === '') {
        return null;
      }
      const name = ctx.orga?.applications.find((app) => app.id === targetId)?.name ?? targetId;
      return api
        .fetchExposedEnvironment(ctx.client, ctx.ownerId, targetId)
        .then((variables) =>
          variables.length === 0
            ? t('action.linkApp.exposesNothing', { name })
            : t('action.linkApp.exposes', { name, count: variables.length, names: nameList(variables) }),
        );
    },
    ready: (_ctx, v) => str(v.targetAppId) !== '',
    run: async (ctx, v) => {
      await api.linkApplication(ctx.client, ctx.ownerId, ctx.appId, str(v.targetAppId));
      return { message: t('action.link.done'), navigateTo: 'dependencies', refresh: true };
    },
  },
  {
    id: 'unlink-app',
    cliHint: 'clever service unlink-app',
    title: 'action.unlinkApp.title',
    description: 'action.unlink.description',
    submitLabel: 'action.unlink.submit',
    danger: true,
    keywords: ['unlink', 'délier', 'application', 'service'],
    fields: (ctx, prefill) => [
      {
        name: 'targetAppId',
        label: t('action.linkApp.app'),
        type: 'select',
        required: true,
        options: (ctx.orga?.applications ?? [])
          .filter((app) => app.id === str(prefill.targetAppId))
          .map((app) => ({ value: app.id, label: app.name })),
      },
    ],
    cli: (ctx, v) => `clever service unlink-app ${str(v.targetAppId)} ${appFlag(ctx)}`,
    run: async (ctx, v) => {
      await api.unlinkApplication(ctx.client, ctx.ownerId, ctx.appId, str(v.targetAppId));
      return { message: t('action.unlink.done'), navigateTo: 'dependencies', refresh: true };
    },
  },
  {
    id: 'env-set',
    cliHint: 'clever env set',
    title: 'action.envSet.title',
    description: 'action.envSet.description',
    submitLabel: 'common.save',
    keywords: ['env', 'set', 'variable', 'environnement', 'environment'],
    fields: () => [
      {
        name: 'name',
        label: t('action.envSet.name'),
        type: 'text',
        required: true,
        mono: true,
        pattern: ENV_NAME_PATTERN,
        patternHelp: t('action.envSet.nameHelp'),
      },
      { name: 'value', label: t('action.envSet.value'), type: 'textarea', mono: true, rows: 3 },
    ],
    cli: (ctx, v) => `clever env set ${str(v.name)} ${shellQuote(str(v.value))} ${appFlag(ctx)}`,
    run: async (ctx, v) => {
      await api.setEnvironmentVariable(ctx.client, ctx.ownerId, ctx.appId, str(v.name), str(v.value));
      return {
        message: t('action.envSet.done', { name: str(v.name) }),
        navigateTo: 'env',
        refresh: true,
        envChanged: true,
      };
    },
  },
  {
    id: 'env-rm',
    cliHint: 'clever env rm',
    title: 'action.envRm.title',
    danger: true,
    submitLabel: 'common.remove',
    keywords: ['env', 'rm', 'remove', 'variable', 'supprimer', 'delete'],
    fields: (ctx, prefill) => {
      const names = (ctx.app?.environment ?? []).map((variable) => variable.name);
      const options = names.map((name) => ({ value: name, label: name }));
      const prefilled = str(prefill.name);
      if (prefilled !== '' && !names.includes(prefilled)) {
        options.unshift({ value: prefilled, label: prefilled });
      }
      return options.length > 0
        ? [{ name: 'name', label: t('action.envRm.variable'), type: 'select', required: true, options, mono: true }]
        : [
            {
              name: 'name',
              label: t('action.envRm.variable'),
              type: 'text',
              required: true,
              mono: true,
              pattern: ENV_NAME_PATTERN,
            },
          ];
    },
    cli: (ctx, v) => `clever env rm ${str(v.name)} ${appFlag(ctx)}`,
    run: async (ctx, v) => {
      await api.deleteEnvironmentVariable(ctx.client, ctx.ownerId, ctx.appId, str(v.name));
      return {
        message: t('action.envRm.done', { name: str(v.name) }),
        navigateTo: 'env',
        refresh: true,
        envChanged: true,
      };
    },
  },
  {
    id: 'env-import',
    cliHint: 'clever env import',
    title: 'action.envImport.title',
    description: 'action.envImport.description',
    submitLabel: 'env.import',
    keywords: ['env', 'import', 'dotenv', 'importer'],
    fields: () => [
      {
        name: 'raw',
        label: t('action.envImport.content'),
        type: 'textarea',
        required: true,
        mono: true,
        rows: 10,
        placeholder: 'DATABASE_URL=postgres://…\nFEATURE_FLAG=true',
      },
      { name: 'replace', label: t('action.envImport.replace'), type: 'checkbox', default: false },
    ],
    cli: (ctx) => `clever env import ${appFlag(ctx)} < .env`,
    run: async (ctx, v) => {
      const { variables, errors } = api.parseEnvFile(str(v.raw));
      if (errors.length > 0) {
        throw new Error(errors.join('\n'));
      }
      if (variables.length === 0) {
        throw new Error(t('action.envImport.none'));
      }
      let environment = variables;
      if (!v.replace) {
        const current = await api.fetchEnvironment(ctx.client, ctx.ownerId, ctx.appId);
        const merged = new Map(current.environment.map((variable) => [variable.name, variable.value]));
        for (const variable of variables) {
          merged.set(variable.name, variable.value);
        }
        environment = [...merged.entries()].map(([name, value]) => ({ name, value }));
      }
      await api.replaceEnvironment(ctx.client, ctx.ownerId, ctx.appId, environment);
      return {
        message: t('action.envImport.done', { count: variables.length }),
        navigateTo: 'env',
        refresh: true,
        envChanged: true,
      };
    },
  },
  {
    id: 'domain-add',
    cliHint: 'clever domain add',
    title: 'action.domainAdd.title',
    submitLabel: 'common.add',
    keywords: ['domain', 'domaine', 'dns', 'ajouter'],
    fields: () => [
      {
        name: 'domain',
        label: t('action.domain.domain'),
        type: 'text',
        required: true,
        mono: true,
        placeholder: t('action.domainAdd.placeholder'),
        pattern: /^[a-z0-9.-]+(\/[^\s]*)?$/i,
        patternHelp: t('action.domainAdd.help'),
      },
    ],
    cli: (ctx, v) => `clever domain add ${str(v.domain)} ${appFlag(ctx)}`,
    run: async (ctx, v) => {
      await api.addDomain(ctx.client, ctx.ownerId, ctx.appId, str(v.domain).toLowerCase());
      return { message: t('action.domainAdd.done', { domain: str(v.domain) }), refresh: true };
    },
  },
  {
    id: 'domain-rm',
    cliHint: 'clever domain rm',
    title: 'action.domainRm.title',
    danger: true,
    submitLabel: 'common.remove',
    keywords: ['domain', 'domaine', 'rm', 'supprimer', 'remove'],
    fields: (ctx) => [
      {
        name: 'domain',
        label: t('action.domain.domain'),
        type: 'select',
        required: true,
        mono: true,
        options: (ctx.app?.domains ?? []).map((domain) => ({ value: domain.domain, label: domain.domain })),
      },
    ],
    cli: (ctx, v) => `clever domain rm ${str(v.domain)} ${appFlag(ctx)}`,
    run: async (ctx, v) => {
      await api.removeDomain(ctx.client, ctx.ownerId, ctx.appId, str(v.domain));
      return { message: t('action.domainRm.done', { domain: str(v.domain) }), refresh: true };
    },
  },
  {
    id: 'domain-primary',
    cliHint: 'clever domain favourite set',
    title: 'action.domainPrimary.title',
    submitLabel: 'action.domainPrimary.submit',
    keywords: ['domain', 'domaine', 'favourite', 'principal', 'primary'],
    fields: (ctx) => [
      {
        name: 'domain',
        label: t('action.domain.domain'),
        type: 'select',
        required: true,
        mono: true,
        options: (ctx.app?.domains ?? []).map((domain) => ({ value: domain.domain, label: domain.domain })),
      },
    ],
    cli: (ctx, v) => `clever domain favourite set ${str(v.domain)} ${appFlag(ctx)}`,
    run: async (ctx, v) => {
      await api.setPrimaryDomain(ctx.client, ctx.ownerId, ctx.appId, str(v.domain));
      return {
        message: t('action.domainPrimary.done', { domain: str(v.domain) }),
        refresh: true,
      };
    },
  },
];

export function findAction(id: string): ActionDefinition | null {
  return ACTIONS.find((action) => action.id === id) ?? null;
}

/** The value of the scale form's build field for the application as it is. */
const BUILD_DISABLED = 'disabled';

function currentBuildFlavor(ctx: ActionContext): string {
  const app = ctx.app;
  if (app == null) {
    return '';
  }
  return app.hasSeparatedBuild && app.buildFlavor != null ? app.buildFlavor.name : BUILD_DISABLED;
}

/** The switches of `clever config update` the overview shows, with the application field each one sets. */
export const CONFIG_OPTIONS = [
  { cli: 'sticky-sessions', field: 'hasStickySessions', label: 'overview.stickySessions' },
  { cli: 'zero-downtime', field: 'isZeroDowntimeDeploymentEnabled', label: 'overview.zeroDowntime' },
  { cli: 'force-https', field: 'shouldForceHttps', label: 'overview.forceHttps' },
  { cli: 'cancel-on-push', field: 'cancelOnPush', label: 'overview.cancelOnPush' },
] as const satisfies ReadonlyArray<{ cli: string; field: keyof Application; label: MessageKey }>;

type ConfigOption = (typeof CONFIG_OPTIONS)[number];

function changedOptions(ctx: ActionContext, values: ActionValues): Array<{ option: ConfigOption; enabled: boolean }> {
  return CONFIG_OPTIONS.filter((option) => values[option.field] !== undefined)
    .map((option) => ({ option, enabled: values[option.field] === true }))
    .filter(({ option, enabled }) => ctx.app == null || ctx.app[option.field] !== enabled);
}

const BUCKET_REFUSALS: Record<NonNullable<ReturnType<typeof api.bucketCreationRefusal>>, MessageKey> = {
  invalid: 'action.bucketCreate.invalid',
  exists: 'action.bucketCreate.exists',
  tooMany: 'action.bucketCreate.tooMany',
};

/**
 * Whether an action is offered on this page: its target, for an add-on its provider, and for an
 * application, once loaded, whether it applies to it.
 */
export function offersAction(
  action: ActionDefinition,
  target: 'app' | 'addon',
  providerId?: string,
  app?: Application | null,
): boolean {
  return (
    (action.target ?? 'app') === target &&
    (action.providers == null || (providerId != null && action.providers.includes(providerId))) &&
    (action.appliesTo == null || app == null || action.appliesTo(app))
  );
}

/** The name of the application, from the page's copy or else the summary's. */
function appName(ctx: ActionContext): string {
  return ctx.app?.name ?? ctx.orga?.applications.find((app) => app.id === ctx.appId)?.name ?? '';
}

function nameField(current: string): ActionField {
  return { name: 'name', label: t('action.rename.name'), type: 'text', required: true, default: current };
}

/** The name to type before a deletion goes ahead. */
function confirmField(name: string): ActionField {
  return {
    name: 'confirm',
    label: t('action.delete.confirm', { name }),
    type: 'text',
    required: true,
    mono: true,
  };
}

/**
 * What goes with an add-on: its data, the variables of the applications linked to it, for an
 * operator what it runs on, and for the views sync's add-on, the sync.
 */
function addonDeletionConsequences(ctx: ActionContext): string[] {
  const addon = ctx.addon;
  if (addon == null) {
    return [];
  }
  const lines = [t('action.addonDelete.data')];
  const linked = ctx.linkedApps ?? [];
  if (linked.length > 0) {
    lines.push(t('action.addonDelete.linked', { apps: linked.map((app) => app.name).join(', ') }));
  }
  if (operatorKind(addon.providerId) != null) {
    // Neither the API nor the documentation says whether they go with it: the reader is told to look.
    lines.push(
      ctx.operatorEntrypoint == null
        ? t('action.addonDelete.operator')
        : t('action.addonDelete.operatorOn', { app: ctx.operatorEntrypoint }),
    );
  }
  if (isSyncAddon(ctx.ownerId, addon)) {
    lines.push(t('action.addonDelete.sync'));
  }
  return lines;
}

function isNewName(current: string, values: ActionValues): boolean {
  const name = str(values.name);
  return name !== '' && name !== current;
}

function appFlag(ctx: ActionContext): string {
  return `--app ${ctx.appId}`;
}

/** The names of a few variables, the rest as "…". */
function nameList(variables: readonly { name: string }[], shown = 6): string {
  const names = variables.slice(0, shown).map((variable) => variable.name);
  return variables.length > shown ? `${names.join(', ')}, …` : names.join(', ');
}

function str(value: ActionValue | undefined): string {
  return value == null ? '' : String(value).trim();
}

function num(value: ActionValue | undefined): number {
  const parsed = typeof value === 'number' ? value : Number.parseInt(String(value ?? ''), 10);
  return Number.isNaN(parsed) ? 0 : parsed;
}

export { shellQuote };
