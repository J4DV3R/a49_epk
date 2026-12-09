import { hasText, t } from '@core/i18n';
import type { Locale } from '@core/i18n/locales';
import { registry } from '@modules/index';
import type { PanelCommonTexts } from './clientText';

export { CONTENT_CHANGED_EVENT, errorTextFromCode, type PanelCommonTexts } from './clientText';

/** Resolución en el servidor de los textos i18n para pasarlos a las islas del panel (`panel.*`). */

export function commonPanelTexts(locale: Locale): PanelCommonTexts {
  const tr = (key: string) => t(key, locale);
  return {
    loading: tr('panel.common.loading'),
    save: tr('panel.common.save'),
    saving: tr('panel.common.saving'),
    saved: tr('panel.common.saved'),
    create: tr('panel.common.new'),
    edit: tr('panel.common.edit'),
    del: tr('panel.common.delete'),
    confirmDelete: tr('panel.common.confirmDelete'),
    cancel: tr('panel.common.cancel'),
    copy: tr('ui.copy.action'),
    copied: tr('ui.copy.done'),
    back: tr('panel.common.back'),
    errorGeneric: tr('auth.error.generic'),
    errorForbidden: tr('panel.error.forbidden'),
    errorConflict: tr('panel.error.conflict'),
    errorRateLimited: tr('auth.error.rateLimited'),
    errorInvalid: tr('panel.error.invalid'),
    empty: tr('panel.common.empty'),
    status: tr('panel.common.status'),
    published: tr('panel.status.published'),
    draft: tr('panel.status.draft'),
  };
}

export function moduleNavInputs(locale: Locale) {
  return registry
    .list()
    .filter((mod) => mod.key !== 'contact')
    .map((mod) => ({
      key: mod.key,
      label: mod.admin?.label[locale] ?? mod.admin?.label.es ?? mod.key,
    }));
}

export function fieldLabelsMap(
  moduleKey: string,
  fieldNames: readonly string[],
  locale: Locale,
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const name of fieldNames) {
    const specificKey = `panel.field.${moduleKey}.${name}`;
    const genericKey = `panel.field.${name}`;
    if (hasText(specificKey, locale)) {
      out[name] = t(specificKey, locale);
    } else if (hasText(genericKey, locale)) {
      out[name] = t(genericKey, locale);
    } else {
      out[name] = name;
    }
  }
  return out;
}

export function optionLabelsMap(locale: Locale): Record<string, string> {
  return {
    draft: t('panel.status.draft', locale),
    published: t('panel.status.published', locale),
    scheduled: t('panel.eventStatus.scheduled', locale),
    cancelled: t('panel.eventStatus.cancelled', locale),
    postponed: t('panel.eventStatus.postponed', locale),
    rescheduled: t('panel.eventStatus.rescheduled', locale),
    moved_online: t('panel.eventStatus.moved_online', locale),
    admin: t('panel.role.admin', locale),
    editor: t('panel.role.editor', locale),
  };
}
