import { createClient, type SupabaseClient } from '@supabase/supabase-js';

/**
 * Public connection details for the JotOS backend (Supabase project "tiny-mana-jams", schema `jotos`).
 * The publishable key is designed to be public: every table is locked down and all access goes through
 * validated, server-authoritative `jotos_*` functions. Override with VITE_SUPABASE_URL / VITE_SUPABASE_PUBLISHABLE_KEY.
 */
export const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL as string | undefined) ?? 'https://epvpekylasvxoipxyvku.supabase.co';
export const SUPABASE_KEY = (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined) ?? 'sb_publishable_TLoH_YF1GCoDR4ts-hPLnQ_N12xZ-YT';

let client: SupabaseClient | null = null;

export function supabase(): SupabaseClient {
  if (!client) {
    client = createClient(SUPABASE_URL, SUPABASE_KEY, {
      auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: 'jotos.auth' },
    });
  }
  return client;
}

/** Call a jotos_* RPC and throw on transport/database errors. */
export async function rpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await supabase().rpc(fn, args);
  if (error) throw new Error(error.message);
  return data as T;
}

/** True when the URL carries a magic-link code or a stored session exists (so we start in online mode). */
export function hasOnlineHint(): boolean {
  try {
    if (new URLSearchParams(window.location.search).has('code')) return true;
    return !!localStorage.getItem('jotos.auth');
  } catch { return false; }
}
