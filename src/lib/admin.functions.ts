import { createServerFn } from "@tanstack/react-start";

/** Platform-wide data is returned only after the backend verifies the admin role. */
export const getAdminAnalytics = createServerFn({ method: "GET" }).handler(async () => {
  const { getRequest } = await import("@tanstack/react-start/server");
  const authorization = getRequest().headers.get("authorization");
  const token = authorization?.startsWith("Bearer ") ? authorization.slice(7).trim() : null;
  const { loadAdminAnalytics } = await import("@/lib/admin.server");
  return loadAdminAnalytics(token);
});
