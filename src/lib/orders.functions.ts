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

/** Single-order lookup; the database enforces owner or matching-order access. */
export const getOrderByReference = createServerFn({ method: "GET" })
  .inputValidator((input: unknown) => z.object({ reference: z.string().min(6).max(64) }).parse(input))
  .handler(async ({ data }) => {
    const { lookupOrder } = await import("@/lib/order-access.server");
    return lookupOrder(data.reference, null);
  });

/** Never expose phone-wide history; return only the matching order. */
export const getOrdersByRecipient = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) =>
    z.object({ recipient: z.string().min(6).max(20), reference: z.string().trim().min(6).max(64) }).parse(input),
  )
  .handler(async ({ data }) => {
    const { lookupOrder } = await import("@/lib/order-access.server");
    const row = await lookupOrder(data.reference, data.recipient);
    return row ? [row] : [];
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
