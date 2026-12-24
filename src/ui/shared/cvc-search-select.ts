import { css, html, nothing, type PropertyValues } from 'lit';
import { customElement, property, query, state } from 'lit/decorators.js';
import { repeat } from 'lit/directives/repeat.js';
import { t } from '../../core/i18n.js';
import { searchOptions, type SearchOption } from '../../core/option-search.js';
import { CvcElement } from './cvc-element.js';
import { sharedStyles } from './styles.js';

/**
 * One choice in a long list, found by typing (#48): a search field with the
 * list always open under it, for the forms of the action dialog. ↓ and ↑ move,
 * Enter chooses, and Enter again on the choice asks to submit. Typing drops the
 * choice, so what is chosen is always in sight.
 *
 * Emits `cvc-select-change` with the value, empty when dropped, and
 * `cvc-select-submit`.
 */
@customElement('cvc-search-select')
export class CvcSearchSelect extends CvcElement {
  /** Makes a `<label for>` of the form reach the field. */
  static readonly formAssociated = true;

  @property({ attribute: false }) options: readonly SearchOption[] = [];
  @property() value = '';
  /** The name of the field: a label outside the shadow root does not name the input. */
  @property() label = '';
  @property() placeholder = '';

  @state() private text = '';
  /** The row the keyboard is on, -1 for none. */
  @state() private active = -1;

  @query('input') private input?: HTMLInputElement;

  #results: SearchOption[] = [];

  constructor() {
    super();
    this.addEventListener('click', (event) => {
      // A click on the label lands on the element itself, not on something in it.
      if (event.composedPath()[0] === this) {
        this.focus();
      }
    });
  }

  override focus(): void {
    void this.updateComplete.then(() => this.input?.focus());
  }

  override willUpdate(changed: PropertyValues<this>): void {
    // `text` is private, so not a key of PropertyValues<this>.
    if (changed.has('options') || (changed as PropertyValues).has('text')) {
      this.#results = searchOptions(this.options, this.text);
      this.active = Math.min(this.active, this.#results.length - 1);
    }
  }

  private choose(index: number): void {
    const option = this.#results[index];
    if (option == null) {
      return;
    }
    this.active = index;
    this.change(option.value);
  }

  private change(value: string): void {
    if (value !== this.value) {
      this.value = value;
      this.dispatchEvent(new CustomEvent('cvc-select-change', { detail: value, bubbles: true, composed: true }));
    }
  }

  private search(text: string): void {
    this.text = text;
    // The best match is ready for Enter; without a search, nothing is.
    this.active = text.trim() === '' ? -1 : 0;
    this.renderRoot.querySelector('ul')?.scrollTo({ top: 0 });
    this.change('');
  }

  private move(step: 1 | -1): void {
    const count = this.#results.length;
    if (count === 0) {
      return;
    }
    this.active = this.active < 0 ? (step === 1 ? 0 : count - 1) : (this.active + step + count) % count;
    void this.updateComplete.then(() => {
      this.renderRoot.querySelector('li.active')?.scrollIntoView({ block: 'nearest' });
    });
  }

  private readonly onKeyDown = (event: KeyboardEvent) => {
    if (event.isComposing || event.metaKey || event.ctrlKey || event.altKey) {
      return;
    }
    switch (event.key) {
      case 'ArrowDown':
      case 'ArrowUp':
        event.preventDefault();
        this.move(event.key === 'ArrowDown' ? 1 : -1);
        break;
      case 'Enter': {
        event.preventDefault();
        const option = this.#results[this.active];
        if (option != null && option.value === this.value) {
          this.dispatchEvent(new CustomEvent('cvc-select-submit', { bubbles: true, composed: true }));
        } else {
          this.choose(this.active);
        }
        break;
      }
      case 'Escape':
        // A first Esc clears the search, the next one is for the dialog.
        if (this.text !== '') {
          event.preventDefault();
          event.stopPropagation();
          this.search('');
        }
        break;
    }
  };

  override render() {
    const results = this.#results;
    return html`
      <input
        type="search"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded=${results.length > 0 ? 'true' : 'false'}
        aria-controls="options"
        aria-activedescendant=${this.active >= 0 ? `option-${this.active}` : nothing}
        aria-label=${this.label}
        placeholder=${this.placeholder}
        autocomplete="off"
        spellcheck="false"
        .value=${this.text}
        @input=${(event: Event) => this.search((event.currentTarget as HTMLInputElement).value)}
        @keydown=${this.onKeyDown}
      />
      <ul
        id="options"
        role="listbox"
        aria-label=${this.label}
        tabindex="-1"
        ?hidden=${results.length === 0}
        @mousedown=${(event: MouseEvent) => event.preventDefault()}
      >
        ${repeat(
          results,
          (option) => option.value,
          (option, index) => this.renderOption(option, index),
        )}
      </ul>
      <p class=${results.length === 0 ? 'muted small none' : 'sr-only'} role="status">
        ${
          results.length > 0
            ? t('searchSelect.count', { count: results.length })
            : this.options.length === 0
              ? t('searchSelect.empty')
              : t('searchSelect.none', { query: this.text.trim() })
        }
      </p>
    `;
  }

  private renderOption(option: SearchOption, index: number) {
    const chosen = option.value === this.value;
    const tags = option.tags ?? [];
    return html`<li
      id="option-${index}"
      role="option"
      aria-selected=${chosen ? 'true' : 'false'}
      class=${`${index === this.active ? 'active' : ''} ${chosen ? 'chosen' : ''}`}
      @mousemove=${() => (this.active = index)}
      @click=${() => this.choose(index)}
    >
      ${
        option.logo
          ? html`<img src=${option.logo} alt="" width="20" height="20" loading="lazy" />`
          : html`<span class="logo"></span>`
      }
      <span class="text">
        <span class="line">
          <span class="name" title=${option.label}>${option.label}</span>
          ${option.detail ? html`<span class="detail muted">${option.detail}</span>` : nothing}
        </span>
        ${
          tags.length > 0
            ? html`<span class="tags" title=${tags.join(', ')}
                >${tags.map((tag) => html`<span class="tag">${tag}</span>`)}</span
              >`
            : nothing
        }
      </span>
      <span class="check" aria-hidden="true">${chosen ? '✓' : ''}</span>
    </li>`;
  }

  static override styles = [
    sharedStyles,
    css`
      :host {
        display: flex;
        flex-direction: column;
        gap: 0.35rem;
      }
      input {
        width: 100%;
      }
      ul {
        margin: 0;
        padding: 0.25rem 0;
        max-height: min(19rem, 38vh);
        overflow-y: auto;
        overscroll-behavior: contain;
        list-style: none;
        border: 1px solid var(--cvc-border);
        border-radius: var(--cvc-radius);
      }
      ul[hidden] {
        display: none;
      }
      li {
        display: flex;
        align-items: center;
        gap: 0.6rem;
        padding: 0.35rem 0.7rem;
        cursor: pointer;
      }
      /* One background only, for the row the keyboard or the mouse is on; the choice has its check. */
      li.active {
        background: color-mix(in srgb, var(--cvc-accent) 12%, transparent);
      }
      li img,
      li .logo {
        flex: none;
        width: 20px;
        height: 20px;
        border-radius: 4px;
      }
      .text {
        flex: 1;
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 0.15rem;
      }
      .line {
        display: flex;
        align-items: baseline;
        justify-content: space-between;
        gap: 0.75rem;
      }
      .name {
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      li.chosen .name {
        font-weight: 600;
      }
      .detail {
        flex: none;
        font-size: 0.8rem;
      }
      .tags {
        display: flex;
        gap: 0.3rem;
        overflow: hidden;
      }
      .tag {
        flex: none;
        padding: 0 0.4rem;
        font-size: 0.7rem;
        line-height: 1.5;
        white-space: nowrap;
        border-radius: 999px;
        color: var(--cvc-info);
        background: color-mix(in srgb, var(--cvc-info) 10%, transparent);
      }
      .check {
        flex: none;
        width: 1rem;
        text-align: right;
        color: var(--cvc-accent);
        font-weight: 600;
      }
      .none {
        padding: 0.35rem 0;
        overflow-wrap: anywhere;
      }
      .sr-only {
        position: absolute;
        width: 1px;
        height: 1px;
        overflow: hidden;
        clip-path: inset(50%);
        white-space: nowrap;
      }
    `,
  ];
}

declare global {
  interface HTMLElementTagNameMap {
    'cvc-search-select': CvcSearchSelect;
  }
}
