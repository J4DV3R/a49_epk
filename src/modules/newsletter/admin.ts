import type { ModuleAdmin } from '@core/modules';

export const admin: ModuleAdmin = {
  label: { es: 'Newsletter' },
  omit: ['confirm_token_hash', 'confirm_expires_at', 'unsubscribe_token_hash'],
  actions: [
    {
      key: 'export',
      label: { es: 'Exportar CSV' },
      endpoint: '/api/admin/newsletter/export',
      method: 'GET',
      adminOnly: true,
      download: true,
    },
  ],
};
