import { createClient } from '@supabase/supabase-js';

/**
 * Verifies the JWT Bearer token from the incoming Request.
 * Returns { user, error }
 */
export async function verifyAuth(req) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  // Fallback to local user if Supabase Auth credentials are not configured yet
  if (!supabaseUrl || !supabaseAnonKey || supabaseAnonKey.trim() === '') {
    return {
      user: { id: 'default_user', email: 'local@user.dev' },
      isFallback: true,
      error: null,
    };
  }

  const authHeader = req.headers.get('authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return {
      user: null,
      error: 'Unauthorized: Please log in to continue.',
    };
  }

  const token = authHeader.replace(/^Bearer\s+/i, '').trim();
  if (!token) {
    return {
      user: null,
      error: 'Unauthorized: Missing session token.',
    };
  }

  try {
    const supabase = createClient(supabaseUrl, supabaseAnonKey);
    const { data, error } = await supabase.auth.getUser(token);

    if (error || !data?.user) {
      return {
        user: null,
        error: error?.message || 'Session expired or invalid. Please sign in again.',
      };
    }

    return { user: data.user, error: null };
  } catch (err) {
    return {
      user: null,
      error: 'Authentication failed: ' + err.message,
    };
  }
}
