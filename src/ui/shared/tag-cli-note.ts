import { html, type TemplateResult } from 'lit';
import { t } from '../../core/i18n.js';

/** What goes with the `clever tags` commands of a tag dialog: they are experimental, to be enabled once. */
export function tagCliNote(): TemplateResult {
  const [before, after] = t('tagDialog.cliEquivalent').split('{command}');
  return html`${before}<code>clever features enable tags</code>${after}`;
}
