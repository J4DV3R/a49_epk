/** Textos de la biblioteca de media en las islas del panel (los resuelve `mediaPanelTexts`). */
export interface MediaTexts {
  uploadTitle: string;
  fileLabel: string;
  kindLabel: string;
  kindImage: string;
  kindDocument: string;
  altEsLabel: string;
  altEnLabel: string;
  creditLabel: string;
  bwFilterLabel: string;
  versionLabel: string;
  uploadBtn: string;
  uploading: string;
  resizedNotice: string;
  fileTooLarge: string;
  existingTitle: string;
  pathLabel: string;
  noStorage: string;
  choose: string;
  change: string;
  remove: string;
  none: string;
  libraryTab: string;
  uploadTab: string;
  select: string;
  close: string;
  replace: string;
  replaceHint: string;
  usedIn: string;
  unused: string;
  inUse: string;
  open: string;
  all: string;
}

/** Textos de las fotos de una galería en el panel. */
export interface GalleryTexts {
  photosTitle: string;
  addPhoto: string;
  caption: string;
  moveUp: string;
  moveDown: string;
  removePhoto: string;
  saveFirst: string;
}

/** Tamaño en MB con una cifra decimal, en español (`5,1`). */
export function formatMb(bytes: number): string {
  return new Intl.NumberFormat('es', { maximumFractionDigits: 1 }).format(bytes / 1_000_000);
}
