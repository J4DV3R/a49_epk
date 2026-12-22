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
  errorUnpublishable: string;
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
  if (code === 'unpublishable') return common.errorUnpublishable;
  return common.errorGeneric;
}

/** Formatea una fecha o instante en DD-MM-AAAA HH:MM para el panel. */
export function formatDateTimeEs(value: string | number | Date): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  const pad = (n: number) => String(n).padStart(2, '0');
  const day = pad(date.getDate());
  const month = pad(date.getMonth() + 1);
  const year = date.getFullYear();
  const hours = pad(date.getHours());
  const minutes = pad(date.getMinutes());
  return `${day}-${month}-${year} ${hours}:${minutes}`;
}
