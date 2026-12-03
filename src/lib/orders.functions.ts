import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { orderInputSchema, orderFailure } from "@/lib/order-submission";

const createSchema = orderInputSchema;

/** Creates a pending order and returns the Paystack payment reference. */
export const createPendingOrder = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => createSchema.parse(input))
  .handler(async ({ data }) => {
    const { getRequest } = await import("@tanstack/react-start/server");
    const { insertPendingOrder } = await import("@/lib/order-submission.server");
    const authorization = getRequest().headers.get("authorization");
    let token: string | null = null;
    if (authorization) {
      if (!authorization.startsWith("Bearer ")) return orderFailure("ORDER_AUTH_FAILED");
      token = authorization.slice(7);
    }
    // The database verifies the token and sets ownership itself.
    return insertPendingOrder(data, token);
  });

/** Public status lookup by unguessable payment reference. */
export const getOrderByReference = createServerFn({ method: "GET" })
  .inputValidator((input: unknown) => z.object({ reference: z.string().min(6).max(64) }).parse(input))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { data: row, error } = await supabaseAdmin
      .from("orders")
      .select("reference, order_id, item, amount, currency, country, status, paid_at, created_at, recipient")
      .eq("reference", data.reference)
      .maybeSingle();

    if (error) throw new Error("Could not load order");
    if (!row) return null;

    // Mask the recipient number so the shareable link never exposes it fully.
    const masked = row.recipient.replace(/^(\d{3})\d+(\d{2})$/, "$1•••••$2");
    return { ...row, recipient: masked };
  });

/** Order history for a recipient number, used by the public order tracker. */
export const getOrdersByRecipient = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) =>
    z.object({ recipient: z.string().min(6).max(20) }).parse(input),
  )
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { data: rows, error } = await supabaseAdmin
      .from("orders")
      .select("reference, order_id, item, amount, currency, country, status, paid_at, created_at")
      .eq("recipient", data.recipient)
      .order("created_at", { ascending: false })
      .limit(5);

    if (error) throw new Error("Could not load orders");
    return rows ?? [];
  });

/** Same as createPendingOrder, but attaches the order to the signed-in customer. */
export const createMyPendingOrder = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => createSchema.parse(input))
  .handler(async ({ data }) => {
    const { insertPendingOrder } = await import("@/lib/order-submission.server");
    const authorization = (await import("@tanstack/react-start/server")).getRequest().headers.get("authorization");
    if (!authorization?.startsWith("Bearer ")) return orderFailure("ORDER_AUTH_FAILED");
    const token = authorization.slice(7).trim();
    if (!token) return orderFailure("ORDER_AUTH_FAILED");
    // The backend verifies this bearer and derives ownership via auth.uid().
    // Avoid the generated middleware's server-env dependency on external hosts.
    return insertPendingOrder(data, token);
  });
