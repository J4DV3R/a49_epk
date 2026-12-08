// Módulo de prueba para los tests del descubrimiento (no forma parte de la web).
import { z } from 'astro/zod';
import { defineModule } from '@core/modules';
import HomeSection from './components/HomeSection.astro';

const schema = z.object({ id: z.string() });
type Demo = z.infer<typeof schema>;

export default defineModule<Demo>({
  key: 'demo',
  audience: 'public',
  order: 1,
  schema,
  repository: {
    list: async () => [],
    get: async () => null,
    create: async (data) => data,
    update: async (id) => ({ id }),
    delete: async () => undefined,
  },
  isVisible: async () => true,
  homeSection: { order: 1, component: HomeSection },
});
