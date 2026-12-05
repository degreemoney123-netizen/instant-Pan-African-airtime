import assert from "node:assert/strict";
import { callerClient, verifyVendor } from "./access.server";

let requests = 0;
const mock = (vendor: boolean, valid = true) => (async (input: RequestInfo | URL) => {
  requests++;
  const url = String(input);
  if (url.includes("/auth/v1/user")) return new Response(JSON.stringify(valid ? {
    id: "11111111-1111-4111-8111-111111111111", email: "buyer@example.com", aud: "authenticated", role: "authenticated",
  } : { message: "Invalid token" }), { status: valid ? 200 : 401, headers: { "Content-Type": "application/json" } });
  return new Response(JSON.stringify(vendor), { headers: { "Content-Type": "application/json" } });
}) as typeof fetch;

await assert.rejects(verifyVendor(null, mock(true)), /Sign in/);
assert.equal(requests, 0, "Logged-out visitors cannot access wallets");
await assert.rejects(verifyVendor("buyer-token", mock(false)), /Vendor access required/);
await assert.rejects(verifyVendor("forged-token", mock(true, false)), /Sign in/);
assert.equal((await verifyVendor("vendor-token", mock(true))).userId, "11111111-1111-4111-8111-111111111111");

const anonymous = callerClient(null, (async (_input, init) => {
  assert.equal(new Headers(init?.headers).has("authorization"), false);
  return new Response("null", { headers: { "Content-Type": "application/json" } });
}) as typeof fetch);
await anonymous.rpc("lookup_order", { p_reference: "unknown-reference" });
console.log("Visitor, buyer, vendor, invalid-token checks passed");