import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseKey = import.meta.env.VITE_SUPABASE_KEY

/**
 * Keep the offline-first UI usable when a deployment has not yet received its
 * public Supabase build variables. Without this guard, createClient throws at
 * module load and the entire React app renders as a blank page.
 */
export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseKey)
export const supabase = createClient(
  supabaseUrl || 'https://offline.biochain.invalid',
  supabaseKey || 'offline-unconfigured-key',
)
