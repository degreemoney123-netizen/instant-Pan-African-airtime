import assert from "node:assert/strict";
import { loadAdminAnalytics } from "./admin.server";

const deniedResponse = () => new Response(
  JSON.stringify({ code: "42501", message: "Admin access required" }),
  { status: 403, headers: { "content-type": "application/json" } },
);

let requested = false;
const trackingFetch = (async () => {
  requested = true;
  return deniedResponse();
}) as typeof fetch;

await assert.rejects(
  loadAdminAnalytics(null, trackingFetch),
  /Sign in with an admin account/,
);
assert.equal(requested, false);

const deniedFetch = (async () => deniedResponse()) as typeof fetch;
await assert.rejects(
  loadAdminAnalytics("header.payload.signature", deniedFetch),
  /Admin access required/,
);

console.log("Admin analytics access checks passed");
