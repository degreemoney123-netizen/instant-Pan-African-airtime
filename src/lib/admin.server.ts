import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database } from "@/integrations/supabase/types";

const moneySchema = z.object({ currency: z.string(), amount: z.number() });

const adminAnalyticsSchema = z.object({
  generatedAt: z.string(),
  totalOrders: z.number().int(),
  paidOrders: z.number().int(),
  pendingOrders: z.number().int(),
  vendorCount: z.number().int(),
  revenue: z.array(moneySchema),
  payouts: z.array(moneySchema),
  orders: z.array(z.object({
    reference: z.string(),
    orderId: z.string(),
    recipient: z.string(),
    customerEmail: z.string().nullable(),
    item: z.string(),
    amount: z.number(),
    currency: z.string(),
    country: z.string(),
    status: z.string(),
    provider: z.string(),
    userId: z.string().nullable(),
    createdAt: z.string(),
  })),
  vendors: z.array(z.object({
    userId: z.string(),
    name: z.string(),
    email: z.string().nullable(),
    phone: z.string().nullable(),
    balance: z.number(),
    currency: z.string(),
    orderCount: z.number().int(),
    totalSales: z.number(),
    joinedAt: z.string().nullable(),
  })),
});

export type AdminAnalytics = z.infer<typeof adminAnalyticsSchema>;

/**
 * Reads platform analytics with the caller's bearer token. The database function
 * derives the user from that verified token and rejects anyone without admin.
 * Public connection values are hardcoded because Vercel has no backend env vars.
 */
export async function loadAdminAnalytics(
  accessToken: string | null,
  fetcher: typeof fetch = fetch,
): Promise<AdminAnalytics> {
  if (!accessToken || accessToken.split(".").length !== 3) {
    throw new Error("Sign in with an admin account to view analytics");
  }

  const url = "https://wajrkgfyewkyfnfjcfmi.supabase.co";
  const key = "sb_publishable_kxpHEpISz0ehH4l7R6YyiQ_wB-3gbxP";
  const client = createClient<Database>(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      headers: { Authorization: `Bearer ${accessToken}` },
      fetch: (input, init) => {
        const headers = new Headers(input instanceof Request ? input.headers : undefined);
        new Headers(init?.headers).forEach((value, name) => headers.set(name, value));
        if (headers.get("Authorization") === `Bearer ${key}`) headers.delete("Authorization");
        headers.set("apikey", key);
        return fetcher(input, { ...init, headers });
      },
    },
  });

  const { data, error } = await client.rpc("get_admin_analytics");
  if (error) {
    if (error.code === "42501" || error.message.includes("Admin access required")) {
      throw new Error("Admin access required");
    }
    console.error("[Admin analytics] Request failed", { code: error.code });
    throw new Error("Could not load admin analytics");
  }

  return adminAnalyticsSchema.parse(data);
}
