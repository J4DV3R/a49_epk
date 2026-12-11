import type { MediaKind } from './mediaClient';

/**
 * Campos de los formularios del panel que apuntan a un archivo de la biblioteca: se editan con el
 * selector de media (`MediaField`) en vez de escribir el id. El tipo dice qué archivos ofrece.
 */
const MEDIA_FIELD_KINDS: Readonly<Record<string, MediaKind>> = {
  poster_id: 'image',
  report_image_id: 'image',
  photo_id: 'image',
  cover_id: 'image',
  image_id: 'image',
};

/** Tipo de archivo de un campo, o `undefined` si no es un campo de media. */
export function mediaFieldKind(moduleKey: string, fieldName: string): MediaKind | undefined {
  // Los documentos del EPK son archivos descargables (PDF, o fotos y logos en alta).
  if (fieldName === 'media_id') return moduleKey === 'epk' ? 'document' : 'image';
  return Object.hasOwn(MEDIA_FIELD_KINDS, fieldName) ? MEDIA_FIELD_KINDS[fieldName] : undefined;
}
