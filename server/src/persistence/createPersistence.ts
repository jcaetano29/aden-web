import { InMemoryPersistence, type PersistenceService } from "./PersistenceService.js";
import { SupabasePersistence } from "./SupabasePersistence.js";

export function createPersistence(env: NodeJS.ProcessEnv = process.env): PersistenceService {
  const url = env.SUPABASE_URL?.trim();
  const serviceKey = env.SUPABASE_SERVICE_KEY?.trim();
  if (url && serviceKey) {
    return new SupabasePersistence(url, serviceKey);
  }
  if (env.NODE_ENV === 'production') {
    throw new Error('Producción requiere SUPABASE_URL y SUPABASE_SERVICE_KEY; no se permite persistencia temporal.');
  }

  console.warn(
    "[aden] SUPABASE_URL/SUPABASE_SERVICE_KEY ausentes — persistencia in-memory (no persiste entre reinicios)",
  );
  return new InMemoryPersistence();
}
