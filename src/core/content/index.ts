import { ContentService } from './ContentService';
import { SeedSource } from './SeedSource';

/**
 * Contenido de la web para las páginas y los generadores. Hoy sale de las semillas; WP3 cambia
 * aquí el origen por `DbSource` sin tocar ninguna página.
 */
export const content = new ContentService(new SeedSource());

export { ContentService, type ContentSource } from './ContentService';
export { SeedSource } from './SeedSource';
export * from './schemas';
