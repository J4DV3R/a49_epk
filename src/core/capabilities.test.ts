import { describe, expect, it } from 'vitest';
import { capabilities, computeCapabilities } from './capabilities';

describe('capabilities', () => {
  it('sin configuración de correo, mail es false', () => {
    expect(computeCapabilities({})).toEqual({ mail: false });
    expect(computeCapabilities({ RESEND_API_KEY: 'k', MAIL_FROM: 'a' })).toEqual({ mail: false });
    expect(computeCapabilities({ RESEND_API_KEY: '', MAIL_FROM: 'a', MAIL_TO: 'b' })).toEqual({
      mail: false,
    });
  });

  it('con la configuración de correo completa, mail es true', () => {
    expect(computeCapabilities({ RESEND_API_KEY: 'k', MAIL_FROM: 'a', MAIL_TO: 'b' })).toEqual({
      mail: true,
    });
  });

  it('expone las capacidades del entorno como booleanos', () => {
    expect(typeof capabilities.mail).toBe('boolean');
  });
});
