/**
 * Rama en la que escribe el panel (`GITHUB_BRANCH`), con dos salvaguardas para no escribir nunca
 * en `main` por accidente:
 * - sin `GITHUB_BRANCH` explícita, el almacenamiento queda desactivado (no hay valor por defecto);
 * - en una vista previa de Vercel (`VERCEL_ENV=preview`) solo se escribe en la rama de esa
 *   vista previa (`VERCEL_GIT_COMMIT_REF`); si no coincide, queda desactivado.
 */
export interface BranchEnv {
  GITHUB_BRANCH?: string | undefined;
  VERCEL_ENV?: string | undefined;
  VERCEL_GIT_COMMIT_REF?: string | undefined;
}

export type BranchResolution = { branch: string } | { branch: null; reason: string };

export function resolveStorageBranch(env: BranchEnv): BranchResolution {
  const branch = env.GITHUB_BRANCH?.trim();
  if (!branch) {
    return { branch: null, reason: 'sin GITHUB_BRANCH: el almacenamiento queda desactivado' };
  }
  if (env.VERCEL_ENV === 'preview' && branch !== env.VERCEL_GIT_COMMIT_REF) {
    return {
      branch: null,
      reason:
        'vista previa con GITHUB_BRANCH distinta de su rama: el almacenamiento queda desactivado',
    };
  }
  return { branch };
}
