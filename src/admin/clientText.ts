/** Tipos y utilidades de texto compartidas por las islas Preact del panel (solo cliente/puro). */

export const CONTENT_CHANGED_EVENT = 'a49:content-changed';

export interface PanelCommonTexts {
  loading: string;
  save: string;
  saving: string;
  saved: string;
  create: string;
  edit: string;
  del: string;
  confirmDelete: string;
  cancel: string;
  copy: string;
  copied: string;
  back: string;
  errorGeneric: string;
  errorForbidden: string;
  errorConflict: string;
  errorRateLimited: string;
  errorInvalid: string;
  empty: string;
  status: string;
  published: string;
  draft: string;
}

export function errorTextFromCode(code: string, common: PanelCommonTexts): string {
  if (code === 'forbidden') return common.errorForbidden;
  if (code === 'conflict') return common.errorConflict;
  if (code === 'rate_limited') return common.errorRateLimited;
  if (code === 'invalid') return common.errorInvalid;
  return common.errorGeneric;
}
