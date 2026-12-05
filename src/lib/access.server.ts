import { createClient } from "@supabase/supabase-js";
import { createMiddleware } from "@tanstack/react-start";
import type { Database } from "@/integrations/supabase/types";

export function callerClient(token: string | null, fetcher: typeof fetch = fetch) {
  const key = "sb_publishable_kxpHEpISz0ehH4l7R6YyiQ_wB-3gbxP";
  return createClient<Database>("https://wajrkgfyewkyfnfjcfmi.supabase.co", key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      fetch: (input, init) => {
        const headers = new Headers(input instanceof Request ? input.headers : undefined);
        new Headers(init?.headers).forEach((v, k) => headers.set(k, v));
        if (headers.get("Authorization") === `Bearer ${key}`) headers.delete("Authorization");
        headers.set("apikey", key);
        return fetcher(input, { ...init, headers });
      },
    },
  });
}

export async function verifyVendor(token: string | null, fetcher: typeof fetch = fetch) {
  if (!token) throw new Error("Sign in with a vendor account");
  const supabase = callerClient(token, fetcher);
  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data.user) throw new Error("Sign in with a vendor account");
  const access = await supabase.rpc("can_use_vendor_wallet");
  if (access.error || access.data !== true) throw new Error("Vendor access required");
  return { supabase, userId: data.user.id, claims: { email: data.user.email } };
}

export const requireVendorAccess = createMiddleware({ type: "function" }).server(async ({ next }) => {
  const { getRequest } = await import("@tanstack/react-start/server");
  const header = getRequest().headers.get("authorization");
  const token = header?.startsWith("Bearer ") ? header.slice(7).trim() : null;
  return next({ context: await verifyVendor(token) });
});