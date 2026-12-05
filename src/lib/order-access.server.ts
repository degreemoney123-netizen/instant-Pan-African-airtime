import { z } from "zod";
import { callerClient } from "@/lib/access.server";

const order = z.object({
  reference: z.string(), order_id: z.string(), item: z.string(), amount: z.number(),
  currency: z.string(), country: z.string(), status: z.string(),
  paid_at: z.string().nullable(), created_at: z.string(), recipient: z.string(),
});

export async function lookupOrder(reference: string, recipient: string | null) {
  const { getRequest } = await import("@tanstack/react-start/server");
  const header = getRequest().headers.get("authorization");
  const token = header?.startsWith("Bearer ") ? header.slice(7).trim() : null;
  const { data, error } = await callerClient(token).rpc("lookup_order", {
    p_reference: reference, ...(recipient ? { p_recipient: recipient } : {}),
  });
  if (error) throw new Error("Could not load order");
  return data ? order.parse(data) : null;
}