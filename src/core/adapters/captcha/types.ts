/**
 * Antispam (Adapter, diseño 4.4). Hoy, ALTCHA alojado en la propia web: prueba de trabajo,
 * sin cookies ni terceros (RNF-08). Los módulos y endpoints solo conocen esta interfaz.
 */
export interface CaptchaVerifier {
  /** `true` si el payload del widget es válido, no ha caducado y no se había usado. */
  verify(payload: string): Promise<boolean>;
}

export interface CaptchaAdapter extends CaptchaVerifier {
  /** Reto que el widget resuelve en el navegador (JSON). */
  createChallenge(): Promise<unknown>;
}

/** Registro de retos usados (anti-replay). */
export interface ReplayStore {
  /** Marca el reto como usado. `false` si ya lo estaba. Atómico. */
  markUsed(id: string, expiresAt: Date): Promise<boolean>;
}
