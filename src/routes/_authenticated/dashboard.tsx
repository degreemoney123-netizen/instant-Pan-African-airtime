import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { getAdminAnalytics } from "@/lib/admin.functions";
import { SiteFooter } from "@/components/SiteFooter";

const title = "Admin & Merchant Analytics — FastData Africa";
const description = "Secure FastData Africa administration for platform orders, revenue, vendor payouts and vendor accounts.";

export const Route = createFileRoute("/_authenticated/dashboard")({
  beforeLoad: async () => {
    const { data: auth } = await supabase.auth.getUser();
    if (!auth.user) throw redirect({ to: "/auth" });
    const { data: isAdmin, error } = await supabase.rpc("has_role", {
      _user_id: auth.user.id,
      _role: "admin",
    });
    if (error || !isAdmin) throw redirect({ to: "/vendor" });
  },
  head: () => ({
    meta: [
      { title },
      { name: "description", content: description },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: DashboardPage,
});

function money(currency: string, amount: number) {
  try {
    return new Intl.NumberFormat("en-GH", { style: "currency", currency }).format(amount);
  } catch {
    return `${currency} ${amount.toFixed(2)}`;
  }
}

function date(value: string | null) {
  return value ? new Date(value).toLocaleString() : "Not available";
}

function DashboardPage() {
  const fetchAnalytics = useServerFn(getAdminAnalytics);
  const analytics = useQuery({
    queryKey: ["admin-analytics"],
    queryFn: () => fetchAnalytics(),
    retry: false,
    refetchInterval: 30_000,
  });

  if (analytics.isPending) {
    return <main className="flex min-h-screen items-center justify-center text-sm text-muted-foreground">Checking admin access and loading analytics…</main>;
  }

  if (analytics.error || !analytics.data) {
    return (
      <main className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center px-4 text-center">
        <h1 className="text-2xl font-bold">Admin access required</h1>
        <p className="mt-2 text-sm text-muted-foreground">This page is restricted. Vendor accounts can only see their own dashboard.</p>
        <Link to="/vendor" className="mt-5 rounded-xl bg-primary px-5 py-3 text-sm font-bold text-primary-foreground">Open my vendor dashboard</Link>
      </main>
    );
  }

  const d = analytics.data;
  const cards = [
    { label: "All orders", value: d.totalOrders.toLocaleString() },
    { label: "Paid & delivered", value: d.paidOrders.toLocaleString() },
    { label: "Pending or failed", value: d.pendingOrders.toLocaleString() },
    { label: "Vendors", value: d.vendorCount.toLocaleString() },
  ];

  return (
    <div className="min-h-screen pb-10">
      <header className="bg-hero px-4 pb-10 pt-5 text-primary-foreground">
        <div className="mx-auto max-w-5xl">
          <div className="flex items-center justify-between gap-3">
            <Link to="/" className="text-xs font-bold underline-offset-2 hover:underline">← Back to store</Link>
            <span className="rounded-full bg-primary-foreground/15 px-3 py-1 text-[10px] font-bold uppercase tracking-wide">Admin only</span>
          </div>
          <h1 className="mt-4 text-2xl font-extrabold leading-tight sm:text-3xl">Admin &amp; Merchant Analytics</h1>
          <p className="mt-2 max-w-2xl text-sm text-primary-foreground/80">Live platform-wide orders, revenue and vendor wallet payouts. Access is verified again on every data request.</p>
          <button type="button" onClick={() => void analytics.refetch()} className="mt-4 rounded-xl border border-primary-foreground/25 px-4 py-2 text-xs font-bold">
            {analytics.isFetching ? "Refreshing…" : "Refresh figures"}
          </button>
        </div>
      </header>

      <main className="mx-auto -mt-6 max-w-5xl px-4">
        <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {cards.map((card) => (
            <article key={card.label} className="rounded-2xl border border-border bg-card p-4 shadow-card">
              <p className="text-xs text-muted-foreground">{card.label}</p>
              <p className="mt-1 text-2xl font-extrabold">{card.value}</p>
            </article>
          ))}
        </section>

        <section className="mt-4 grid gap-4 md:grid-cols-2">
          <article className="rounded-2xl border border-border bg-card p-5 shadow-card">
            <h2 className="text-sm font-bold">Confirmed revenue</h2>
            {d.revenue.length ? (
              <ul className="mt-3 space-y-2">{d.revenue.map((r) => <li key={r.currency} className="flex justify-between gap-3 text-sm"><span className="text-muted-foreground">{r.currency}</span><strong>{money(r.currency, r.amount)}</strong></li>)}</ul>
            ) : <p className="mt-3 text-sm text-muted-foreground">No confirmed revenue yet.</p>}
          </article>
          <article className="rounded-2xl border border-border bg-card p-5 shadow-card">
            <h2 className="text-sm font-bold">Vendor wallet payouts</h2>
            {d.payouts.length ? (
              <ul className="mt-3 space-y-2">{d.payouts.map((p) => <li key={p.currency} className="flex justify-between gap-3 text-sm"><span className="text-muted-foreground">{p.currency}</span><strong>{money(p.currency, p.amount)}</strong></li>)}</ul>
            ) : <p className="mt-3 text-sm text-muted-foreground">No vendor wallet balances yet.</p>}
          </article>
        </section>

        <section className="mt-6 rounded-2xl border border-border bg-card p-4 shadow-card sm:p-5">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg font-bold">Latest platform orders</h2>
            <span className="text-xs text-muted-foreground">{d.orders.length} shown</span>
          </div>
          {!d.orders.length ? <p className="mt-4 text-sm text-muted-foreground">No orders yet.</p> : (
            <ul className="mt-3 divide-y divide-border">
              {d.orders.map((order) => (
                <li key={order.reference} className="py-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-semibold">{order.item}</p>
                      <p className="mt-1 break-all text-xs text-muted-foreground">{order.reference} · {order.country} · {order.provider}</p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="font-bold">{money(order.currency, order.amount)}</p>
                      <span className="mt-1 inline-block rounded-full bg-secondary px-2 py-1 text-[10px] font-bold">{order.status}</span>
                    </div>
                  </div>
                  <p className="mt-2 text-xs text-muted-foreground">Recipient: {order.recipient}{order.customerEmail ? ` · ${order.customerEmail}` : ""}</p>
                  <p className="mt-1 text-xs text-muted-foreground">{date(order.createdAt)}</p>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="mt-6 rounded-2xl border border-border bg-card p-4 shadow-card sm:p-5">
          <h2 className="text-lg font-bold">All vendors</h2>
          {!d.vendors.length ? <p className="mt-4 text-sm text-muted-foreground">No vendor accounts yet.</p> : (
            <ul className="mt-3 divide-y divide-border">
              {d.vendors.map((vendor) => (
                <li key={vendor.userId} className="py-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-semibold">{vendor.name}</p>
                      <p className="mt-1 break-all text-xs text-muted-foreground">{vendor.email ?? vendor.phone ?? vendor.userId}</p>
                    </div>
                    <p className="shrink-0 font-bold">{money(vendor.currency, vendor.balance)}</p>
                  </div>
                  <p className="mt-2 text-xs text-muted-foreground">{vendor.orderCount} wallet orders · {money(vendor.currency, vendor.totalSales)} confirmed sales</p>
                  <p className="mt-1 text-xs text-muted-foreground">Joined: {date(vendor.joinedAt)}</p>
                </li>
              ))}
            </ul>
          )}
        </section>

        <p className="mt-4 text-center text-[11px] text-muted-foreground">Updated {date(d.generatedAt)}. Revenue and payouts are grouped by currency.</p>
        <SiteFooter />
      </main>
    </div>
  );
}
