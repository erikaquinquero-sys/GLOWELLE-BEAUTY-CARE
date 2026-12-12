import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const rawSupabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim() ?? ''
const rawSupabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim() ?? ''

function isValidHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value)
    return parsed.protocol === 'https:' || parsed.protocol === 'http:'
  } catch {
    return false
  }
}

function validateSupabaseEnv(): string | null {
  const missingVars: string[] = []

  if (!rawSupabaseUrl || rawSupabaseUrl.includes('your-project-id')) {
    missingVars.push('VITE_SUPABASE_URL')
  }

  if (!rawSupabaseAnonKey || rawSupabaseAnonKey.includes('your-supabase-anon-key')) {
    missingVars.push('VITE_SUPABASE_ANON_KEY')
  }

  if (missingVars.length > 0) {
    return `Supabase configuration error: Missing required environment variable(s): ${missingVars.join(', ')}. Add them to .env.local with your Supabase project URL and public anon key.`
  }

  if (!isValidHttpUrl(rawSupabaseUrl)) {
    return 'Supabase configuration error: VITE_SUPABASE_URL must be a valid http:// or https:// URL.'
  }

  return null
}

export const supabaseConfigError: string | null = validateSupabaseEnv()
export const isSupabaseConfigured: boolean = supabaseConfigError === null

if (supabaseConfigError) {
  console.error(supabaseConfigError)
}

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(rawSupabaseUrl, rawSupabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        storage:
          typeof window !== 'undefined' ? window.localStorage : undefined,
      },
    })
  : null

/**
 * Returns the configured Supabase client or throws a clear configuration error
 * if required environment variables are missing or invalid.
 */
export function getSupabaseClient(): SupabaseClient {
  if (!supabase) {
    throw new Error(supabaseConfigError ?? 'Supabase client is not configured.')
  }

  return supabase
}
