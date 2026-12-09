/**
 * Embeds de terceros (Strategy + Facade, diseño 4.4). **Latente** (R-17): no hay vídeos ni
 * reproductor hasta que exista contenido, así que aquí solo está el contrato. Cuando haga falta,
 * cada proveedor será una `EmbedStrategy` y `EmbedFacade` (WP9) cargará el iframe solo después
 * de que la persona pulse y con aviso (RNF-08): sin cookies de terceros al cargar la página.
 */
export interface EmbedDescriptor {
  /** Clave del proveedor (`youtube`, `bandcamp`…). */
  provider: string;
  /** URL del iframe, en el modo sin cookies del proveedor si lo tiene. */
  src: string;
  /** Título accesible del iframe. */
  title: string;
  /** Proporción para reservar el hueco (`16 / 9`) y evitar saltos (CLS). */
  aspectRatio: string;
  /** Dominio que recibirá datos al pulsar, para el aviso previo. */
  thirdPartyHost: string;
}

export interface EmbedStrategy {
  readonly provider: string;
  /** El proveedor reconoce esta URL pública (p. ej., la de un vídeo). */
  matches(url: URL): boolean;
  describe(url: URL, title: string): EmbedDescriptor;
}
