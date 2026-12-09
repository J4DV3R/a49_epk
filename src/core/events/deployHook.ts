/**
 * Cliente del deploy hook de Vercel: un POST a la URL del hook reconstruye la web con el
 * contenido actual de la base de datos. La URL es secreta (quien la tiene puede desplegar):
 * nunca se escribe en el log.
 */
export interface DeployHook {
  trigger(): Promise<void>;
}

export class VercelDeployHook implements DeployHook {
  constructor(
    private readonly url: string,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {
    if (!/^https:\/\//.test(url)) throw new Error('El deploy hook debe ser una URL https.');
  }

  async trigger(): Promise<void> {
    const response = await this.fetchImpl(this.url, { method: 'POST' });
    if (!response.ok) throw new Error(`El deploy hook respondió HTTP ${response.status}`);
  }
}

/** Sin `VERCEL_DEPLOY_HOOK_URL` (desarrollo, vistas previas): no publica y lo deja en el log. */
export class NullDeployHook implements DeployHook {
  constructor(private readonly log: (message: string) => void = (m) => console.info(m)) {}

  async trigger(): Promise<void> {
    this.log('[publish] sin VERCEL_DEPLOY_HOOK_URL: no se lanza el despliegue');
  }
}
