import { createBrowserClient } from '@supabase/ssr';
import type { Database } from '../../types/database';

/**
 * Cliente de Supabase para su uso en componentes del navegador (Client Components).
 * Utiliza la anon key pública y gestiona automáticamente las sesiones y cookies.
 */
export function createClient() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    throw new Error('Variables de entorno públicas de Supabase faltantes.');
  }

  return createBrowserClient(supabaseUrl, supabaseAnonKey);
}
