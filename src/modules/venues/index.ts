import { defineModule } from '@core/modules';
import { venueSchema } from '@modules/concerts/schema';
import { admin } from './admin';
import { venuesRepository } from './repository';

/**
 * Salas de los conciertos. Solo existe en el panel (`audience: 'admin'`): en la web, cada sala sale
 * con sus conciertos. Una sala con conciertos no se puede borrar (409 `conflict`).
 */
export default defineModule({
  key: 'venues',
  audience: 'admin',
  order: 21,
  schema: venueSchema,
  repository: venuesRepository,
  isVisible: async () => false,
  admin,
});
