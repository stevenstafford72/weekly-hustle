import { createClient } from "@supabase/supabase-js";

/*
  The one Supabase client (sign-in only: our data goes through our own API).
  Both values are public. If either is missing, `supabase` is null and the
  gate says sign-in isn't set up, instead of crashing at import.
*/
const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

export const supabase = url && key ? createClient(url, key) : null;

export function signOut() {
  return supabase?.auth.signOut();
}
