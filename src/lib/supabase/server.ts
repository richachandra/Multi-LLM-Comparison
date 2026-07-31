/* eslint-disable @typescript-eslint/no-explicit-any */
import { createClient, SupabaseClient } from "@supabase/supabase-js";

// Server-only Supabase client using the service role key.
// Never import this file from a client component.
// No generated Database types are used here (schema is small and hand-written
// in supabase/migrations/0001_init.sql), so we type the client as `any` and
// rely on the typed helpers in persistence.ts for row shapes.
let client: SupabaseClient<any, any, any> | null = null;

export function getSupabaseServerClient(): SupabaseClient<any, any, any> {
  if (client) return client;

  const url = process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceKey) {
    throw new Error(
      "SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set on the server."
    );
  }

  client = createClient<any, any, any>(url, serviceKey, {
    auth: { persistSession: false },
  });
  return client;
}
