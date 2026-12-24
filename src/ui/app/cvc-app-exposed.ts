import type { CcApiClient } from '@clevercloud/client/cc-api-client.js';
import { css, html, nothing, type PropertyValues } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { sameVariables, type Variable } from '../../core/addons/config-provider.js';
import { exposedCommands, isRedeployed } from '../../core/app/exposed.js';
import { describeError } from '../../core/clever-client.js';
import { maskValue, toDotenv } from '../../core/env.js';
import { indexActivity, type AppActivity } from '../../core/home/activity.js';
import { dependentApps } from '../../core/home/grouping.js';
import type { HomeStore } from '../../core/home/home-store.js';
import { appStatus } from '../../core/home/status.js';
import { t } from '../../core/i18n.js';
import { keepListView, routeToHash, type Route } from '../../core/router.js';
import {
  fetchExposedEnvironment,
  replaceExposedEnvironment,
  type ApplicationSummary,
  type Deployment,
  type EnvironmentVariable,
  type OrganisationSummary,
} from '../../data/api.js';
import '../addon/cvc-config-provider-editor.js';
import type { EditorCli, VariablesApplyDetail } from '../addon/cvc-config-provider-editor.js';
import { copyToClipboard } from '../shared/clipboard.js';
import '../shared/cvc-cli.js';
import { CvcElement } from '../shared/cvc-element.js';
import { pushToast } from '../shared/events.js';
import { ICON_REFRESH } from '../shared/icons.js';
import { statusIcon, statusMessage } from '../shared/status.js';
import { sharedStyles } from '../shared/styles.js';

const byName = (variables: readonly EnvironmentVariable[]) =>
  [...variables].sort((a, b) => a.name.localeCompare(b.name));

/**
 * `clever published-config` (#49): the variables this application exposes to
 * the applications linked to it, and those applications. Edited as a draft,
 * written in one go; Clever Cloud then redeploys the running ones at once,
 * which the editor names before anything is written.
 */
@customElement('cvc-app-exposed')
export class CvcAppExposed extends CvcElement {
  @property({ attribute: false }) client!: CcApiClient;
  @property() ownerId = '';
  @property() appId = '';
  @property({ type: Number }) revision = 0;
  @property({ attribute: false }) orga: OrganisationSummary | null = null;
  @property({ attribute: false }) store: HomeStore | null = null;

  @state() private variables: EnvironmentVariable[] | null = null;
  @state() private error: string | null = null;
  @state() private loading = false;
  @state() private revealed = false;
  @state() private copied: string | null = null;
  @state() private editing = false;
  @state() private busy = false;
  @state() private editError: string | null = null;

  #activitySource: readonly Deployment[] | null = null;
  #activity: Map<string, AppActivity> = new Map();

  private readonly onStoreChange = () => this.requestUpdate();

  private lastDeployment(appId: string): Deployment | null {
    const deployments = this.store?.get(this.ownerId).deployments ?? null;
    if (deployments !== this.#activitySource) {
      this.#activitySource = deployments;
      this.#activity = indexActivity(deployments ?? []);
    }
    return this.#activity.get(appId)?.last ?? null;
  }

  override disconnectedCallback(): void {
    this.store?.removeEventListener('change', this.onStoreChange);
    super.disconnectedCallback();
  }

  override willUpdate(changed: PropertyValues<this>): void {
    if (changed.has('store')) {
      (changed.get('store') as HomeStore | null | undefined)?.removeEventListener('change', this.onStoreChange);
      this.store?.addEventListener('change', this.onStoreChange);
    }
    if (changed.has('client') || changed.has('ownerId') || changed.has('appId')) {
      this.variables = null;
      this.revealed = false;
      this.editing = false;
      this.editError = null;
      void this.load();
    } else if (changed.has('revision') && !this.editing) {
      void this.load();
    }
  }

  private async load(): Promise<void> {
    if (this.client == null || this.appId === '') {
      return;
    }
    const { client, ownerId, appId } = this;
    this.loading = true;
    this.error = null;
    try {
      const variables = await fetchExposedEnvironment(client, ownerId, appId);
      if (this.appId === appId) {
        this.variables = byName(variables);
      }
    } catch (error) {
      this.error = describeError(error);
    } finally {
      this.loading = false;
    }
  }

  /** The applications linked to this one, as far as this browser knows. */
  private get dependents(): ApplicationSummary[] {
    if (this.orga == null || this.store == null) {
      return [];
    }
    return dependentApps(this.appId, { apps: this.orga.applications, links: this.store.get(this.ownerId).links });
  }

  private get linksPending(): boolean {
    return (this.store?.get(this.ownerId).linksPending ?? 0) > 0;
  }

  private readonly cli: EditorCli = (changes, after) => {
    const cli = exposedCommands(this.appId, changes, after);
    return { command: cli.command, count: cli.count, note: t(cli.import ? 'exposed.cliImport' : 'exposed.cliOne') };
  };

  /** One write of the whole list, after checking nobody changed it since the editing started. */
  private async apply(event: CustomEvent<VariablesApplyDetail>): Promise<void> {
    const { before, after } = event.detail;
    const { client, ownerId, appId } = this;
    const redeployed = this.dependents.filter(isRedeployed).length;
    this.busy = true;
    this.editError = null;
    try {
      if (!sameVariables(await fetchExposedEnvironment(client, ownerId, appId), before)) {
        this.editError = t('cpEdit.conflict');
        return;
      }
      await replaceExposedEnvironment(client, ownerId, appId, after);
      if (this.appId === appId) {
        this.variables = byName(after);
        this.editing = false;
      }
      pushToast(this, {
        kind: 'success',
        message: redeployed === 0 ? t('cpEdit.applied') : t('exposed.appliedRedeploy', { count: redeployed }),
        action: { label: t('cpEdit.undo'), run: () => void this.undo(client, ownerId, appId, after, before) },
      });
    } catch (error) {
      this.editError = describeError(error);
    } finally {
      this.busy = false;
    }
  }

  private async undo(
    client: CcApiClient,
    ownerId: string,
    appId: string,
    written: Variable[],
    previous: Variable[],
  ): Promise<void> {
    try {
      if (!sameVariables(await fetchExposedEnvironment(client, ownerId, appId), written)) {
        pushToast(this, { kind: 'error', message: t('cpEdit.undoConflict') });
        return;
      }
      await replaceExposedEnvironment(client, ownerId, appId, previous);
      if (this.isConnected && this.appId === appId && !this.editing) {
        this.variables = byName(previous);
      }
      pushToast(this, { kind: 'info', message: t('exposed.undone') });
    } catch (error) {
      pushToast(this, { kind: 'error', message: t('cpEdit.undoFailed', { error: describeError(error) }) });
    }
  }

  private async copy(text: string, key: string): Promise<void> {
    if (!(await copyToClipboard(text))) {
      this.error = t('env.clipboardError');
      return;
    }
    this.copied = key;
    setTimeout(() => {
      if (this.copied === key) {
        this.copied = null;
      }
    }, 1500);
  }

  private appHref(appId: string): string {
    const route: Route = { kind: 'app', ownerId: this.ownerId, appId, tab: 'overview' };
    return keepListView(routeToHash(route), route, window.location.hash);
  }

  override render() {
    const variables = this.variables;
    return html`
      <div class="row toolbar">
        <cvc-cli command=${`clever published-config --app ${this.appId}`}></cvc-cli>
        <span class="grow"></span>
        ${
          // Editing shows the values, copies nothing yet and must not reload under the draft.
          this.editing
            ? nothing
            : html`<button
                  type="button"
                  class="primary"
                  ?disabled=${variables == null}
                  @click=${() => {
                    this.editError = null;
                    this.editing = true;
                  }}
                >
                  ${t('common.edit')}
                </button>
                <button
                  type="button"
                  class="ghost"
                  ?disabled=${variables == null || variables.length === 0}
                  @click=${() => (this.revealed = !this.revealed)}
                >
                  ${this.revealed ? t('addon.env.hide') : t('addon.env.show')}
                </button>
                <button
                  type="button"
                  class="ghost"
                  ?disabled=${variables == null || variables.length === 0}
                  @click=${() => this.copy(toDotenv(variables ?? []), '*')}
                >
                  ${this.copied === '*' ? t('common.copied') : t('env.copyDotenv')}
                </button>
                <button type="button" class="ghost with-icon" ?disabled=${this.loading} @click=${this.load}>
                  ${ICON_REFRESH} ${t('common.refresh')}
                </button>`
        }
      </div>
      <p class="muted small hint">${t('exposed.hint')}</p>
      ${this.error ? html`<p class="error" role="alert">${this.error}</p>` : nothing}
      ${
        variables == null
          ? html`<p class="empty">${t('common.loading')}</p>`
          : this.editing
            ? html`<cvc-config-provider-editor
                .variables=${variables}
                .cli=${this.cli}
                ?busy=${this.busy}
                .error=${this.editError}
                @cvc-variables-apply=${this.apply}
                @cvc-variables-cancel=${() => (this.editing = false)}
              >
                ${this.renderRedeploy()}
              </cvc-config-provider-editor>`
            : html`${this.renderVariables(variables)} ${this.renderDependents()}`
      }
    `;
  }

  private renderVariables(variables: EnvironmentVariable[]) {
    if (variables.length === 0) {
      return html`<p class="empty">${t('exposed.none')}</p>`;
    }
    return html`<div class="card table">
      <table>
        <tbody>
          ${variables.map(
            (variable) =>
              html`<tr>
                <td class="name mono">${variable.name}</td>
                <td class="value mono">${this.revealed ? variable.value : maskValue(variable.value)}</td>
                <td class="actions">
                  <button type="button" class="ghost small" @click=${() => this.copy(variable.value, variable.name)}>
                    ${this.copied === variable.name ? t('common.copied') : t('common.copy')}
                  </button>
                </td>
              </tr>`,
          )}
        </tbody>
      </table>
    </div>`;
  }

  /** What a write redeploys: the running applications linked to this one; the stopped ones are named apart. */
  private renderRedeploy() {
    const dependents = this.dependents;
    const redeployed = dependents.filter(isRedeployed);
    const stopped = dependents.filter((app) => !isRedeployed(app));
    const names = (apps: ApplicationSummary[]) => html`<strong>${apps.map((app) => app.name).join(', ')}</strong>`;
    return html`<div slot="redeploy" class="redeploy small">
      ${this.linksPending ? html`<p class="muted">${t('exposed.linksPending')}</p>` : nothing}
      <p>
        ${
          redeployed.length === 0
            ? t('exposed.noRedeploy')
            : html`${t('exposed.redeploy', { count: redeployed.length })} ${names(redeployed)}`
        }
      </p>
      ${stopped.length > 0 ? html`<p class="muted">${t('exposed.stopped', { count: stopped.length })} ${names(stopped)}</p>` : nothing}
    </div>`;
  }

  private renderDependents() {
    const dependents = this.dependents;
    return html`<section class="card dependents">
      <h3>${t('exposed.dependents')} <span class="count">${dependents.length}</span></h3>
      ${
        dependents.length === 0
          ? html`<p class="muted small">${this.linksPending ? t('common.loading') : t('exposed.noDependent')}</p>`
          : html`<ul class="plain items">
              ${dependents.map((app) => {
                const status = appStatus(app.state, this.lastDeployment(app.id));
                return html`<li>
                  <img src=${app.variantLogoUrl} alt="" width="20" height="20" loading="lazy" />
                  <a class="name" href=${this.appHref(app.id)}>${app.name}</a>
                  <span class="status" title=${statusMessage(status)}>${statusIcon(status)}</span>
                </li>`;
              })}
            </ul>`
      }
      <p class="muted small note">${t('deps.dependentsHint')}</p>
    </section>`;
  }

  static override styles = [
    sharedStyles,
    css`
      .toolbar {
        margin-bottom: 0.4rem;
      }
      .grow {
        flex: 1;
      }
      .hint {
        margin: 0 0 0.75rem;
        max-width: 60rem;
      }
      .card.table {
        padding: 0 0.5rem;
        overflow-x: auto;
      }
      td.name {
        width: 1%;
        white-space: nowrap;
        font-weight: 600;
      }
      td.value {
        overflow-wrap: anywhere;
      }
      td.actions {
        width: 1%;
        text-align: right;
        white-space: nowrap;
      }
      button.small {
        padding: 0.2rem 0.5rem;
        font-size: 0.8rem;
      }
      .dependents {
        margin-top: 0.75rem;
        max-width: 32rem;
      }
      .dependents h3 {
        margin: 0 0 0.6rem;
      }
      .dependents .count {
        margin-left: 0.3rem;
        font-weight: 400;
        font-size: 0.85rem;
        color: var(--cvc-muted);
      }
      ul.plain {
        list-style: none;
        margin: 0;
        padding: 0;
      }
      ul.items {
        display: flex;
        flex-direction: column;
        gap: 0.45rem;
      }
      ul.items li {
        display: flex;
        align-items: center;
        gap: 0.5rem;
        min-width: 0;
      }
      ul.items img {
        flex: none;
        border-radius: 4px;
      }
      ul.items .name {
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      ul.items .status {
        display: inline-flex;
        flex: none;
      }
      .note {
        margin: 0.75rem 0 0;
      }
      .redeploy {
        display: flex;
        flex-direction: column;
        gap: 0.3rem;
      }
      .redeploy p {
        margin: 0;
      }
    `,
  ];
}

declare global {
  interface HTMLElementTagNameMap {
    'cvc-app-exposed': CvcAppExposed;
  }
}
