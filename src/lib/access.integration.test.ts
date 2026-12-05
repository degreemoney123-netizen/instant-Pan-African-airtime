import assert from "node:assert/strict";
import { callerClient } from "./access.server";

// Run against a disposable test user with the two ACCESS-* fixture orders.
const token = process.env["ACCESS_TEST_TOKEN"];
if (!token) throw new Error("A disposable test-user token is required");
const client = callerClient(token);
const { data: identity, error: authError } = await client.auth.getUser(token);
assert.equal(authError, null);
assert.ok(identity.user);
const expectedVendor = process.env["ACCESS_TEST_VENDOR"] === "true";
const access = await client.rpc("can_use_vendor_wallet");
assert.equal(access.error, null);
assert.equal(access.data, expectedVendor);
for (const [table, ownerKey] of [["orders", "user_id"], ["profiles", "id"], ["vendor_wallets", "user_id"], ["wallet_transactions", "user_id"]] as const) {
  const result = await client.from(table).select(ownerKey);
  assert.equal(result.error, null);
  for (const row of result.data ?? []) assert.equal((row as unknown as Record<string, unknown>)[ownerKey], identity.user.id);
  if (!expectedVendor && (table === "vendor_wallets" || table === "wallet_transactions")) assert.equal(result.data?.length, 0);
}
assert.ok((await client.rpc("get_admin_analytics")).error, "Non-admin cannot read platform analytics");
assert.equal((await client.rpc("lookup_order", { p_reference: "ACCESS-OTHER-TEST" })).data, null);
assert.ok((await client.rpc("lookup_order", { p_reference: "ACCESS-OWN-TEST" })).data);
const anon = callerClient(null);
assert.equal((await anon.rpc("lookup_order", { p_reference: "ACCESS-OWN-TEST" })).data, null);
assert.equal((await anon.rpc("lookup_order", { p_reference: "ACCESS-OWN-TEST", p_recipient: "0200000002" })).data, null);
assert.ok((await anon.rpc("lookup_order", { p_reference: "ACCESS-OWN-TEST", p_recipient: "0200000001" })).data);
assert.ok((await anon.rpc("get_admin_analytics")).error);
console.log(`${expectedVendor ? "Vendor" : "Buyer"} and visitor backend ownership checks passed`);