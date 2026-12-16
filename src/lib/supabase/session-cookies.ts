import type { CookieOptions } from "@supabase/ssr";

export function isSupabaseSessionCookie(name: string, supabaseUrl: string) {
  const key = `sb-${new URL(supabaseUrl).hostname.split(".")[0]}-auth-token`;
  return name === key || (name.startsWith(`${key}.`) && /^\d+$/.test(name.slice(key.length + 1)));
}

export function browserSessionCookieOptions(options: CookieOptions): CookieOptions {
  if (options.maxAge !== undefined && options.maxAge <= 0) return options;
  return { ...options, httpOnly: true, secure: true, sameSite: 'lax', expires: undefined, maxAge: undefined };
}
