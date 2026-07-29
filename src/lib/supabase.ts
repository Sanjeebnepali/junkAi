import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";

const rawSupabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const rawSupabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

if (!rawSupabaseUrl || !rawSupabaseAnonKey) {
  throw new Error(
    "Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY",
  );
}

const supabaseUrl: string = rawSupabaseUrl;
const supabaseAnonKey: string = rawSupabaseAnonKey;

/** Anon-key client. Used by the web UI directly, and by API routes to verify tokens. */
export const supabase = createClient<Database>(supabaseUrl, supabaseAnonKey);

export interface AuthenticatedUser {
  id: string;
  email: string | null;
}

/**
 * Client scoped to one user's access token, so RLS (auth.uid()) resolves
 * correctly regardless of which platform (web, iOS, Android) issued the request.
 */
export function createUserScopedClient(accessToken: string) {
  return createClient<Database>(supabaseUrl, supabaseAnonKey, {
    global: { headers: { Authorization: `Bearer ${accessToken}` } },
  });
}

export function getBearerToken(request: Request): string | null {
  const header = request.headers.get("authorization");
  if (!header?.startsWith("Bearer ")) {
    return null;
  }
  return header.slice("Bearer ".length);
}

export async function verifyAccessToken(
  accessToken: string,
): Promise<AuthenticatedUser | null> {
  const { data, error } = await supabase.auth.getUser(accessToken);
  if (error || !data.user) {
    return null;
  }
  return { id: data.user.id, email: data.user.email ?? null };
}

/** Convenience check for routes that only need to know "is this a valid user". */
export async function authenticateRequest(
  request: Request,
): Promise<AuthenticatedUser | null> {
  const token = getBearerToken(request);
  if (!token) {
    return null;
  }
  return verifyAccessToken(token);
}

/** Client-side helper: the current session's access token, for authenticated fetch() calls. */
export async function getClientAccessToken(): Promise<string | null> {
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token ?? null;
}
