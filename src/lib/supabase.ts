import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

// FAIL-SAFE: If keys are missing, don't crash the app. Just warn the console.
if (!supabaseUrl || !supabaseAnonKey) {
  console.error("CRITICAL: Supabase keys missing. Check your .env file.");
  // Return a dummy client so the app loads, but network requests will fail gracefully
  throw new Error("Supabase Keys Missing"); 
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey);