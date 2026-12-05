import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { OrderDialog } from "@/components/OrderDialog";
import { VendorSection } from "@/components/VendorSection";
import { CountryRegionBar } from "@/components/CountryRegionBar";
import { OrderTracker } from "@/components/OrderTracker";
import { UtilitySection } from "@/components/UtilitySection";
import { WaecSection } from "@/components/WaecSection";
import { SalesTicker } from "@/components/SalesTicker";
import { TrustBadges } from "@/components/TrustBadges";
import { Testimonials } from "@/components/Testimonials";
import { PromoBanner } from "@/components/PromoBanner";
import { SocialProofWall } from "@/components/SocialProofWall";
import { ReferralCard } from "@/components/ReferralCard";
import { SiteFooter } from "@/components/SiteFooter";
import { SupportBar } from "@/components/SupportBar";
import { AgentLeaderboard } from "@/components/AgentLeaderboard";
import { AssistantChat } from "@/components/AssistantChat";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { ReceiptModal, type Receipt } from "@/components/ReceiptModal";
import { useLang } from "@/lib/i18n";
import { useAccess } from "@/lib/useAccess";
import {
  BundleFilters,
  filterBundles,
  type BundleFilterId,
} from "@/components/BundleFilters";
import {
  ACCENT_BG,
  ACCENT_BUTTON,
  COUNTRIES,
  bundlesFor,
  formatMoney,
  waLink,
  type Bundle,
  type Country,
} from "@/lib/fastdata";

const title = "FastData Africa — Instant Data Bundles Across Africa";
const description =
  "Buy non-expiry mobile data in Ghana, Nigeria, Kenya, South Africa, Egypt and more. Local currency Paystack & Mobile Money checkout, plus a pan-African agent programme.";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title },
      { name: "description", content: description },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function Index() {
  const { t } = useLang();
  const { isAdmin, isVendor } = useAccess();
  const [country, setCountry] = useState<Country>(COUNTRIES[0] as Country);
  const [netId, setNetId] = useState(country.networks[0]!.id);
  const [bundle, setBundle] = useState<Bundle | null>(null);
  const [open, setOpen] = useState(false);
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<BundleFilterId>("all");

  const netIndex = Math.max(
    0,
    country.networks.findIndex((n) => n.id === netId),
  );
  const active = country.networks[netIndex]!;
  const bundles = useMemo(() => bundlesFor(country, netIndex), [country, netIndex]);
  const visibleBundles = useMemo(
    () => filterBundles(bundles, query, filter),
    [bundles, query, filter],
  );
  const featured =
    visibleBundles.find((b) => b.tag === "Best value") ??
    visibleBundles.find((b) => b.tag) ??
    visibleBundles[0] ??
    null;
  const rest = visibleBundles.filter((b) => b !== featured);



  const changeCountry = (c: Country) => {
    setCountry(c);
    setNetId(c.networks[0]!.id);
  };

  return (
    <div className="min-h-screen bg-surface pb-28">
      <header className="bg-hero rounded-b-[2.25rem] px-5 pt-5 pb-14 text-primary-foreground">
        <div className="mx-auto max-w-md">
          <div className="flex items-center justify-between gap-2">
            <span className="font-display text-xl font-bold tracking-tight text-gold">
              FastData Africa
            </span>
            <div className="flex items-center gap-2">
              <a
                href="#tracking"
                className="rounded-full border border-primary-foreground/25 px-3 py-1 text-[11px] font-bold"
              >
                {t("nav_track")}
              </a>
              <a
                href="#waec"
                className="rounded-full border border-primary-foreground/25 px-3 py-1 text-[11px] font-bold"
              >
                WAEC
              </a>
              <Link
                to="/account"
                className="rounded-full border border-primary-foreground/25 px-3 py-1 text-[11px] font-bold"
              >
                {t("nav_account")}
              </Link>
              {isVendor ? <Link
                to="/vendor"
                className="rounded-full border border-primary-foreground/25 px-3 py-1 text-[11px] font-bold"
              >
                Vendor
              </Link> : null}
              {isAdmin ? <Link
                to="/dashboard"
                className="rounded-full border border-primary-foreground/25 px-3 py-1 text-[11px] font-bold"
              >
                {t("nav_dashboard")}
              </Link> : null}
              <LanguageSwitcher />
            </div>
          </div>

          <div className="mt-5 inline-flex items-center gap-2 rounded-full border border-gold/25 bg-gold/10 px-3 py-1">
            <span className="size-2 animate-pulse rounded-full bg-gold" />
            <span className="text-[10px] font-bold uppercase tracking-widest text-gold">
              {t("hero_badge", { n: COUNTRIES.length })}
            </span>
          </div>

          <h1 className="mt-4 font-display text-4xl font-bold leading-tight">
            {t("hero_title1")}
            <br />
            <span className="text-gold">{t("hero_title2")}</span>
          </h1>
          <p className="mt-3 max-w-[19rem] text-sm text-primary-foreground/70">
            {t("hero_sub", { cur: country.currency })}
          </p>

          <div className="mt-6">
            <CountryRegionBar country={country} onChange={changeCountry} />
          </div>

          <div className="mt-5 flex flex-wrap gap-2 text-[11px] font-semibold">
            <span className="rounded-full bg-primary-foreground/10 px-3 py-1.5">
              {t("pill_no_expiry")}
            </span>
            <span className="rounded-full bg-primary-foreground/10 px-3 py-1.5">
              {t("pill_local_currency")}
            </span>
            <span className="rounded-full bg-primary-foreground/10 px-3 py-1.5">
              {t("pill_support")}
            </span>
            <span className="rounded-full bg-primary-foreground/10 px-3 py-1.5">
              {t("pill_bills")}
            </span>
          </div>
        </div>
      </header>


      <main className="mx-auto -mt-8 max-w-md">
        <PromoBanner />
        <section className="px-5">
          <div className="flex gap-2 overflow-x-auto rounded-3xl border border-border bg-card p-2 shadow-pop">
            {country.networks.map((n) => (
              <button
                key={n.id}
                type="button"
                onClick={() => setNetId(n.id)}
                className={`flex-1 whitespace-nowrap rounded-2xl px-3 py-3 text-sm font-bold transition ${
                  netId === n.id ? ACCENT_BG[n.accent] : "text-muted-foreground hover:bg-secondary"
                }`}
              >
                {n.short}
              </button>
            ))}
          </div>

          <div className="mt-7 flex items-end justify-between gap-3">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                {country.flag} {country.name} · {country.currency}
              </p>
              <h2 className="font-display text-xl font-bold">
                {t("bundles_title", { net: active.name })}
              </h2>
            </div>
            <span className="rounded-full bg-secondary px-3 py-1 text-[11px] font-bold text-muted-foreground">
              {t("non_expiry")}
            </span>
          </div>

          <BundleFilters
            query={query}
            filter={filter}
            onQueryChange={setQuery}
            onFilterChange={setFilter}
            placeholder={`Search e.g. 5GB, 10GB, ${country.symbol} 15`}
          />

          {visibleBundles.length === 0 ? (
            <p className="mt-6 rounded-3xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
              {t("no_match", { q: query })}
            </p>
          ) : null}

          {featured ? (
            <article className="relative mt-4 overflow-hidden rounded-3xl bg-navy p-6 text-primary-foreground shadow-pop">
              <div className="pointer-events-none absolute -right-6 -top-6 size-28 rounded-full bg-gold/25 blur-3xl" />
              <div className="relative flex items-start justify-between gap-3">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-widest text-gold">
                    {featured.tag ?? t("featured_tag")}
                  </p>
                  <p className="mt-1 font-display text-2xl font-bold">{featured.size} data</p>
                  <p className="mt-1 text-xs text-primary-foreground/60">
                    {active.short} · never expires
                  </p>
                </div>
                <div className="text-right">
                  <p className="font-display text-2xl font-bold text-gold">
                    {formatMoney(country, featured.price)}
                  </p>
                  <p className="text-[10px] uppercase tracking-widest text-primary-foreground/50">
                    {t("one_off")}
                  </p>
                </div>
              </div>
              <Button
                variant="gold"
                className="relative mt-5 h-13 w-full text-base"
                onClick={() => {
                  setBundle(featured);
                  setOpen(true);
                }}
              >
                {t("buy_now")}
              </Button>
            </article>
          ) : null}

          <div className="mt-4 grid grid-cols-2 gap-4 pb-2">
            {rest.map((b) => (
              <article
                key={b.size}
                className="flex flex-col rounded-3xl border border-border bg-card p-5 shadow-card transition hover:-translate-y-0.5 hover:shadow-pop"
              >
                <div className="flex items-start justify-between gap-1">
                  <span className="font-display text-xl font-bold">{b.size}</span>
                  {b.tag ? (
                    <span className="rounded-full bg-gold/15 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide text-navy">
                      {b.tag}
                    </span>
                  ) : null}
                </div>
                <p className="mt-1 text-xs text-muted-foreground">Non-expiry · {active.short}</p>
                <p className="mt-3 font-display text-lg font-bold">
                  {formatMoney(country, b.price)}
                </p>
                <Button
                  variant={ACCENT_BUTTON[active.accent]}
                  className="mt-3 h-11 w-full rounded-2xl"
                  onClick={() => {
                    setBundle(b);
                    setOpen(true);
                  }}
                >
                  {t("buy_package")}
                </Button>
              </article>
            ))}
          </div>
        </section>


        <section className="mt-8 px-4">
          <div className="rounded-2xl border border-border bg-card p-5 shadow-card">
            <h2 className="text-lg font-bold">
              {t("pay_title", { flag: country.flag, name: country.name })}
            </h2>
            <p className="text-sm text-muted-foreground">
              {t("pay_sub", { cur: country.currency })}
            </p>
            <ul className="mt-4 space-y-2">
              {country.momo.map((m) => (
                <li key={m.label} className="flex justify-between gap-3 text-sm">
                  <span className="text-muted-foreground">{m.label}</span>
                  <span className="font-semibold">{m.value}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <SocialProofWall />

        <TrustBadges />

        <UtilitySection country={country} onReceipt={setReceipt} />

        <WaecSection />

        <OrderTracker />

        <VendorSection country={country} onCountryChange={changeCountry} onReceipt={setReceipt} />

        <AgentLeaderboard />

        <Testimonials />

        <ReferralCard />

        <section className="mt-8 px-4 pb-8">
          <h2 className="text-xl font-bold">{t("how_title")}</h2>
          <ol className="mt-3 space-y-2 text-sm text-muted-foreground">
            <li>{t("step1")}</li>
            <li>{t("step2")}</li>
            <li>{t("step3")}</li>
          </ol>
          <Accordion type="single" collapsible className="mt-4">
            <AccordionItem value="a">
              <AccordionTrigger>{t("faq_countries_q")}</AccordionTrigger>
              <AccordionContent>{t("faq_countries_a")}</AccordionContent>
            </AccordionItem>
            <AccordionItem value="b">
              <AccordionTrigger>{t("faq_speed_q")}</AccordionTrigger>
              <AccordionContent>{t("faq_speed_a")}</AccordionContent>
            </AccordionItem>
            <AccordionItem value="c">
              <AccordionTrigger>{t("faq_currency_q")}</AccordionTrigger>
              <AccordionContent>{t("faq_currency_a", { cur: country.currency })}</AccordionContent>
            </AccordionItem>
            <AccordionItem value="d">
              <AccordionTrigger>{t("faq_agent_q")}</AccordionTrigger>
              <AccordionContent>{t("faq_agent_a")}</AccordionContent>
            </AccordionItem>
          </Accordion>
        </section>

        <SiteFooter />
      </main>

      <SupportBar
        context={`Hello FastData Africa! I need help with a data bundle order in ${country.name}.`}
      />

      <AssistantChat />



      <OrderDialog
        open={open}
        onOpenChange={setOpen}
        bundle={bundle}
        country={country}
        network={active}
        onReceipt={setReceipt}
      />

      <ReceiptModal receipt={receipt} onOpenChange={(v) => !v && setReceipt(null)} />
      <SalesTicker />
    </div>
  );
}
