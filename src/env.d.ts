import type { ResolvedSession } from '@core/auth/sessions';

declare global {
  namespace App {
    interface Locals {
      principal: ResolvedSession | null;
    }
  }
}

export {};
