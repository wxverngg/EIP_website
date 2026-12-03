import { createClient } from '@supabase/supabase-js';
import type { Database } from '../../types/database';

/**
 * Cliente administrativo de Supabase exclusivo para entornos de servidor (Server Actions / Route Handlers).
 * NUNCA debe importarse en Client Components ni exponerse al navegador.
 * Utiliza SUPABASE_SERVICE_ROLE_KEY con privilegios elevados para operaciones autorizadas.
 */
export function createAdminClient() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error('Variables de entorno de Supabase Service Role faltantes en el servidor.');
  }

  return createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
