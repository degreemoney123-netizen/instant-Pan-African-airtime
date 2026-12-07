import type { z } from "zod";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { orderFailure, type orderInputSchema, type OrderCreationResult } from "./order-submission";

function createOrderClient(url: string, key: string, bearerToken: string | null) {
  const validJwt =
    bearerToken && bearerToken.split(".").length === 3 ? bearerToken : null;

  return createClient<Database>(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      headers: validJwt ? { Authorization: `Bearer ${validJwt}` } : {},
      fetch: (input, init) => {
        const headers = new Headers(input instanceof Request ? input.headers : undefined);
        new Headers(init?.headers).forEach((value, name) => headers.set(name, value));
        // Publishable keys are opaque, not JWTs; preserve only caller bearers.
        if (headers.get("Authorization") === `Bearer ${key}`) headers.delete("Authorization");
        headers.set("apikey", key);
        return fetch(input, { ...init, headers });
      },
    },
  });
}

/**
 * Saves a pending order through the create_pending_order database function using
 * the public key, so checkout works on every deployment (Lovable and Vercel)
 * without private keys. Ownership is set in the database from the caller's
 * verified token (accessToken), never from the request body.
 */
export async function insertPendingOrder(
  data: z.infer<typeof orderInputSchema>,
  accessToken: string | null,
): Promise<OrderCreationResult> {
  const reference = `FD-${crypto.randomUUID()}`;
  const url = "https://pznjskschkibdlsignku.supabase.co";
  const key = "sb_publishable_N09vuRuWdCdobeQzUBSkcw_2wOPhCAB";
  if (!url || !key) {
    console.error("[Order creation] Database configuration missing", {
      code: "ORDER_CONFIGURATION",
      missingUrl: !url,
      missingPublishableKey: !key,
    });
    return orderFailure("ORDER_CONFIGURATION");
  }

  const rpcArgs = {
    p_reference: reference,
    p_order_id: data.orderId,
    p_recipient: data.recipient,
    p_item: data.item,
    p_amount: data.amount,
    p_currency: data.currency,
    p_country: data.country,
    ...(data.email ? { p_customer_email: data.email } : {}),
  };

  try {
    let { error } = await createOrderClient(url, key, accessToken).rpc(
      "create_pending_order",
      rpcArgs,
    );

    // If the caller's JWT expired (PGRST301), fall back to an anonymous guest order
    // instead of failing checkout.
    if (error?.code === "PGRST301" && accessToken) {
      const retry = await createOrderClient(url, key, null).rpc(
        "create_pending_order",
        rpcArgs,
      );
      error = retry.error;
    }

    if (error) {
      const redact = (value: string | null) => {
        let text = value ?? "";
        for (const field of [data.recipient, data.email]) {
          if (field) text = text.split(field).join("[redacted]");
        }
        return text;
      };
      console.error("[Order creation] Database insert failed", {
        reference,
        code: error.code,
        message: redact(error.message),
        details: redact(error.details),
        hint: redact(error.hint),
      });
      return orderFailure(error.code || "ORDER_INSERT_FAILED");
    }
    return { reference, error: null };
  } catch {
    console.error("[Order creation] Database request failed", {
      reference,
      code: "ORDER_CONNECTION_FAILED",
    });
    return orderFailure("ORDER_CONNECTION_FAILED");
  }
}
