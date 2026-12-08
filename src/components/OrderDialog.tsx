import { useEffect, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Check, Copy } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { createMyPendingOrder, createPendingOrder } from "@/lib/orders.functions";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/useAuth";
import { useAccess } from "@/lib/useAccess";
import { PAYSTACK_MODE, openPaystackCheckout, paystackCharge } from "@/lib/paystack";
import { FavoriteRecipients } from "@/components/FavoriteRecipients";
import { OrderProgressTimeline } from "@/components/OrderProgressTimeline";
import { downloadReceiptPdf } from "@/lib/receipt-pdf";
import {
  addFavorite,
  loadFavorites,
  removeFavorite,
  type FavoriteRecipient,
} from "@/lib/favorites";
import {
  ACCENT_BG,
  PAYMENT_METHODS,
  detectNetwork,
  formatMoney,
  isValidLocalPhone,
  makeOrderId,
  normalizePhone,
  waLink,
  type Bundle,
  type Country,
  type Network,
  type PaymentMethodId,
} from "@/lib/fastdata";

type Props = {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  bundle: Bundle | null;
  country: Country;
  network: Network;
  onReceipt: (r: {
    orderId: string;
    recipient: string;
    item: string;
    amount: string;
    country: string;
    date: string;
  }) => void;
};

type Step = 1 | 2 | 3;

const STEP_LABELS: Record<Step, string> = {
  1: "Recipient details",
  2: "Payment method",
  3: "Confirm & pay",
};

const FIRST10_CODE = "FIRST10";
const FIRST10_RATE = 0.1;

function CopyRow({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      toast.success(`${label} copied`);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      toast.error("Copy failed — long-press to copy manually");
    }
  };
  return (
    <li className="flex items-center justify-between gap-3 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <button
        type="button"
        onClick={copy}
        className="inline-flex items-center gap-1.5 font-semibold underline-offset-4 hover:underline"
      >
        {value}
        {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
      </button>
    </li>
  );
}

export function OrderDialog({ open, onOpenChange, bundle, country, network, onReceipt }: Props) {
  const [phone, setPhone] = useState("");
  const [netId, setNetId] = useState(network.id);
  const [autoDetected, setAutoDetected] = useState(false);
  const [method, setMethod] = useState<PaymentMethodId>("paystack");
  const [promoInput, setPromoInput] = useState("");
  const [appliedPromo, setAppliedPromo] = useState<string | null>(null);
  const [promoStatus, setPromoStatus] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [checkingPromo, setCheckingPromo] = useState(false);
  const [error, setError] = useState("");
  const [step, setStep] = useState<Step>(1);
  const [reference, setReference] = useState("");
  const [orderIdValue, setOrderIdValue] = useState("");
  const [saving, setSaving] = useState(false);
  const [paying, setPaying] = useState(false);
  const [favorites, setFavorites] = useState<FavoriteRecipient[]>([]);
  const [saveFav, setSaveFav] = useState(false);
  const [favLabel, setFavLabel] = useState("");
  const [stage, setStage] = useState<0 | 1 | 2 | 3>(0);
  const createOrder = useServerFn(createPendingOrder);
  const createMyOrder = useServerFn(createMyPendingOrder);
  const { user } = useAuth();
  const { isVendor } = useAccess();

  useEffect(() => {
    if (open) {
      setNetId(network.id);
      setStep(1);
      setError("");
      setPromoInput("");
      setAppliedPromo(null);
      setPromoStatus(null);
      setReference("");
      setOrderIdValue("");
      setMethod("paystack");
      setAutoDetected(false);
      setSaveFav(false);
      setFavLabel("");
      setStage(0);
      setFavorites(loadFavorites());
    }
  }, [open, network.id]);

  // Simulated live progress once the order is confirmed and paid.
  useEffect(() => {
    if (stage !== 1) return;
    const a = setTimeout(() => setStage(2), 2500);
    return () => clearTimeout(a);
  }, [stage]);

  const active = country.networks.find((x) => x.id === netId) ?? network;
  const local = useMemo(() => normalizePhone(phone, country), [phone, country]);
  const item = bundle ? `${bundle.size} ${active.short} Non-Expiry` : "";

  const subtotal = bundle ? bundle.price : 0;
  const discountAmount =
    bundle && appliedPromo === FIRST10_CODE
      ? Number((subtotal * FIRST10_RATE).toFixed(2))
      : 0;
  const effectivePrice = Math.max(0, Number((subtotal - discountAmount).toFixed(2)));
  const charge = bundle ? paystackCharge(country, effectivePrice) : null;

  const isFirstOrderEligible = async (userId?: string): Promise<boolean> => {
    if (!userId) return true;
    try {
      const { data, error: queryError } = await supabase
        .from("orders")
        .select("id")
        .eq("user_id", userId)
        .in("status", ["paid", "completed", "confirmed", "delivered"])
        .limit(1);

      if (queryError) return true;
      return !data || data.length === 0;
    } catch {
      return true;
    }
  };

  const applyPromoCode = async () => {
    if (checkingPromo) return;
    const normalized = promoInput.trim().toUpperCase();
    setPromoStatus(null);

    if (!normalized) {
      setAppliedPromo(null);
      setPromoStatus({ type: "error", text: "Enter a promo code first." });
      return;
    }

    if (normalized !== FIRST10_CODE) {
      setAppliedPromo(null);
      setPromoStatus({ type: "error", text: "Invalid promo code. Try FIRST10." });
      return;
    }

    setCheckingPromo(true);
    try {
      const eligible = await isFirstOrderEligible(user?.id);
      if (!eligible) {
        setAppliedPromo(null);
        setPromoStatus({
          type: "error",
          text: "FIRST10 only applies to your first completed order.",
        });
        return;
      }

      setAppliedPromo(FIRST10_CODE);
      setPromoStatus({
        type: "success",
        text: "FIRST10 applied — 10% off your first order!",
      });
    } finally {
      setCheckingPromo(false);
    }
  };

  const payWithPaystack = async () => {
    if (!bundle || !charge || !reference) return;
    setPaying(true);
    try {
      await openPaystackCheckout({
        charge,
        reference,
        email: user?.email ?? `customer+${reference.toLowerCase()}@fastdataafrica.com`,
        metadata: {
          order_id: orderIdValue,
          recipient: local,
          recipient_phone: local,
          network: active.short.split(" ")[0]?.toUpperCase(),
          plan_id: item.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""),
          item,
          country: country.name,
          local_amount: charge.localDisplay,
          ...(appliedPromo ? { promo_code: appliedPromo, discount_amount: discountAmount } : {}),
        },
        onSuccess: () => {
          toast.success("Payment confirmed — your bundle is being processed");
          setStage(1);
          void (async () => {
            // Webhook may lag the popup; retry while payment is still being confirmed.
            for (let i = 0; i < 6; i++) {
              try {
                const r = await fetch("/api/public/fulfill-order", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ reference }),
                });
                const j = (await r.json()) as { status?: string };
                if (j.status === "Delivered") {
                  setStage(3);
                  toast.success("Bundle delivered!");
                  return;
                }
                if (j.status === "Pending/Failed") {
                  toast.error("Delivery delayed — our team has been alerted and will retry shortly.");
                  return;
                }
              } catch {
                /* retry */
              }
              await new Promise((res) => setTimeout(res, 4000));
            }
          })();
        },

        onClose: () => toast.info("Checkout closed — your order is saved for later payment"),
      });
    } catch {
      toast.error("Could not open Paystack checkout. Please try again.");
    } finally {
      setPaying(false);
    }
  };

  const onPhoneChange = (value: string) => {
    setPhone(value);
    const guess = detectNetwork(value, country);
    if (guess && guess !== netId) {
      setNetId(guess);
      setAutoDetected(true);
    } else if (!guess) {
      setAutoDetected(false);
    }
  };

  const next = async () => {
    if (saving) return;
    if (step === 1) {
      if (!isValidLocalPhone(phone, country)) {
        setError(`Enter a valid ${country.name} mobile number (e.g. 059XXXXXXX).`);
        return;
      }
      if (saveFav) {
        setFavorites(
          addFavorite({ label: favLabel.trim() || "Saved number", number: local, network: netId }),
        );
        toast.success("Recipient saved for next time");
        setSaveFav(false);
        setFavLabel("");
      }
      setError("");
      setStep(2);
      return;
    }

    if (step === 2) {
      if (!bundle) return;
      setError("");
      setSaving(true);
      const orderId = makeOrderId("FD", local);
      try {
        const payload = {
          data: {
            orderId,
            recipient: local,
            item,
            amount: effectivePrice,
            currency: country.currency,
            country: `${country.flag} ${country.name}`,
            ...(user?.email ? { email: user.email } : {}),
            ...(appliedPromo ? { promoCode: appliedPromo, discountAmount } : {}),
          },
        };
        const res = user ? await createMyOrder(payload) : await createOrder(payload);
        if (res.error || !res.reference) {
          const message = `${res.error?.message ?? "Could not save your order."} (${res.error?.code ?? "ORDER_INSERT_FAILED"})`;
          console.error("[Checkout] Order creation failed", res.error);
          setError(message);
          toast.error(message);
          return;
        }
        setReference(res.reference);
        setOrderIdValue(orderId);
        setStep(3);
        toast.success("Order created — complete payment to confirm");
      } catch (cause) {
        const configurationMissing =
          cause instanceof Error && cause.message.includes("Missing Supabase environment");
        const message = configurationMissing
          ? "Order checkout is unavailable because the site's private connection settings are missing. Please contact support. (ORDER_CONFIGURATION)"
          : "We could not start this order. Please try again or sign in again. (ORDER_REQUEST_FAILED)";
        console.error("[Checkout] Order request failed", {
          code: configurationMissing ? "ORDER_CONFIGURATION" : "ORDER_REQUEST_FAILED",
        });
        setError(message);
        toast.error(message);
      } finally {
        setSaving(false);
      }
    }
  };

  const formattedTotal = bundle ? formatMoney(country, effectivePrice) : "";
  const message =
    bundle &&
    `Hello! I want to buy ${bundle.size} ${active.short} (${country.name} ${country.flag}) for ${formattedTotal}${
      appliedPromo ? ` (${appliedPromo} 10% off)` : ""
    }. Send to Phone Number: ${local}. Payment reference: ${reference}`;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-[92vw] overflow-y-auto rounded-2xl sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-xl">{STEP_LABELS[step]}</DialogTitle>
          <DialogDescription>
            {bundle
              ? `${bundle.size} ${active.short} Non-Expiry — ${formattedTotal} (${country.currency})`
              : ""}
          </DialogDescription>
        </DialogHeader>

        <div className="flex items-center gap-2" aria-hidden>
          {[1, 2, 3].map((s) => (
            <span
              key={s}
              className={`h-1.5 flex-1 rounded-full ${s <= step ? "bg-primary" : "bg-secondary"}`}
            />
          ))}
        </div>

        {step === 1 ? (
          <div className="space-y-4">
            <FavoriteRecipients
              favorites={favorites}
              activeNumber={local}
              onSelect={(f) => {
                setPhone(f.number);
                const match = country.networks.find((x) => x.id === f.network);
                if (match) setNetId(match.id);
                setAutoDetected(false);
                setError("");
              }}
              onRemove={(id) => setFavorites(removeFavorite(id))}
            />

            <div className="space-y-2">
              <Label htmlFor="recipient">Recipient mobile number</Label>
              <div className="flex items-center gap-2">
                <span className="rounded-xl border border-border bg-secondary px-3 py-3 text-sm font-semibold">
                  {country.dial}
                </span>
                <Input
                  id="recipient"
                  inputMode="tel"
                  maxLength={16}
                  placeholder="e.g. 059XXXXXXX"
                  value={phone}
                  onChange={(e) => onPhoneChange(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && void next()}
                  className="h-12 text-base"
                />
              </div>
              {autoDetected ? (
                <p className="text-xs font-semibold text-whatsapp">
                  Network auto-detected: {active.name}
                </p>
              ) : null}
              {error ? <p className="text-sm text-destructive">{error}</p> : null}
            </div>

            <div className="rounded-2xl border border-border bg-card p-3">
              <label className="flex items-center gap-2 text-sm font-semibold">
                <input
                  type="checkbox"
                  checked={saveFav}
                  onChange={(e) => setSaveFav(e.target.checked)}
                  className="size-4 accent-current"
                />
                Save this number for next time
              </label>
              {saveFav ? (
                <Input
                  value={favLabel}
                  onChange={(e) => setFavLabel(e.target.value)}
                  maxLength={20}
                  placeholder="Label e.g. My Phone, Mom, Work"
                  aria-label="Recipient label"
                  className="mt-2 h-11"
                />
              ) : null}
            </div>

            <div className="space-y-2">
              <Label>
                Confirm mobile network in {country.flag} {country.name}
              </Label>
              <div className="grid grid-cols-3 gap-2">
                {country.networks.map((x) => (
                  <button
                    key={x.id}
                    type="button"
                    onClick={() => {
                      setNetId(x.id);
                      setAutoDetected(false);
                    }}
                    className={`rounded-xl border px-2 py-3 text-xs font-semibold transition ${
                      netId === x.id
                        ? `${ACCENT_BG[x.accent]} border-transparent`
                        : "border-border bg-card text-muted-foreground"
                    }`}
                  >
                    {x.short}
                  </button>
                ))}
              </div>
            </div>

            <Button className="h-12 w-full text-base" onClick={() => void next()}>
              Continue
            </Button>
          </div>
        ) : null}

        {step === 2 ? (
          <div className="space-y-4">
            <div className="space-y-2 rounded-2xl border border-border bg-card p-3">
              <Label htmlFor="promo-code">Promo code (10% off first order)</Label>
              <div className="flex gap-2">
                <Input
                  id="promo-code"
                  value={promoInput}
                  onChange={(e) => {
                    setPromoInput(e.target.value);
                    if (appliedPromo) setAppliedPromo(null);
                  }}
                  placeholder="Enter FIRST10"
                  className="h-11 uppercase"
                />
                <Button
                  type="button"
                  variant="secondary"
                  className="h-11 px-4"
                  disabled={checkingPromo}
                  onClick={() => void applyPromoCode()}
                >
                  {checkingPromo ? "Checking…" : "Apply"}
                </Button>
              </div>
              {promoStatus ? (
                <p
                  className={`text-xs font-medium ${
                    promoStatus.type === "success" ? "text-whatsapp" : "text-destructive"
                  }`}
                >
                  {promoStatus.text}
                </p>
              ) : null}
              {bundle ? (
                <div className="border-t border-border pt-2 text-xs space-y-1">
                  <div className="flex justify-between text-muted-foreground">
                    <span>Subtotal</span>
                    <span>{formatMoney(country, subtotal)}</span>
                  </div>
                  {discountAmount > 0 ? (
                    <div className="flex justify-between font-semibold text-whatsapp">
                      <span>Discount ({appliedPromo})</span>
                      <span>-{formatMoney(country, discountAmount)}</span>
                    </div>
                  ) : null}
                  <div className="flex justify-between text-sm font-bold">
                    <span>Total</span>
                    <span>{formattedTotal}</span>
                  </div>
                </div>
              ) : null}
            </div>

            <div className="space-y-2">
              {PAYMENT_METHODS.filter((m) => m.id !== "wallet" || isVendor).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setMethod(m.id)}
                  className={`flex w-full items-center gap-3 rounded-2xl border p-4 text-left transition ${
                    method === m.id ? "border-primary bg-secondary" : "border-border bg-card"
                  }`}
                >
                  <span className="text-2xl">{m.icon}</span>
                  <span className="flex-1">
                    <span className="block text-sm font-bold">{m.name}</span>
                    <span className="block text-xs text-muted-foreground">{m.blurb}</span>
                  </span>
                  <span
                    className={`size-4 rounded-full border-2 ${method === m.id ? "border-primary bg-primary" : "border-border"}`}
                  />
                </button>
              ))}
            </div>

            {method === "wallet" ? (
              <p className="text-xs text-muted-foreground">
                Agent wallet payments are settled from your dashboard balance. Top up in the{" "}
                <Link to="/vendor" className="font-semibold underline underline-offset-4">
                  Agent Portal
                </Link>
                .
              </p>
            ) : null}

            {error ? <p className="text-sm text-destructive">{error}</p> : null}

            <Button className="h-12 w-full text-base" onClick={() => void next()} disabled={saving}>
              {saving ? "Creating order…" : "Continue to confirmation"}
            </Button>
            <button
              type="button"
              onClick={() => setStep(1)}
              className="w-full text-sm text-muted-foreground underline-offset-4 hover:underline"
            >
              Back
            </button>
          </div>
        ) : null}

        {step === 3 ? (
          <div className="space-y-4">
            <dl className="rounded-2xl border border-border bg-secondary p-4 text-sm">
              {[
                ["Package", item],
                ["Recipient", local],
                ["Country", `${country.flag} ${country.name}`],
                ...(discountAmount > 0
                  ? [
                      ["Subtotal", formatMoney(country, subtotal)],
                      [`Promo (${appliedPromo})`, `-${formatMoney(country, discountAmount)}`],
                    ]
                  : []),
                ["Total", formattedTotal],
                ["Reference", reference],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between gap-3 py-1">
                  <dt className="text-muted-foreground">{k}</dt>
                  <dd className="text-right font-semibold">{v}</dd>
                </div>
              ))}
            </dl>

            <div className="space-y-2">
              <p className="text-sm font-bold">
                {stage === 0
                  ? "Awaiting payment"
                  : stage === 3
                    ? "Order complete"
                    : "Order in progress"}
              </p>
              <OrderProgressTimeline stage={stage} />
            </div>

            {method === "momo" ? (
              <div className="rounded-2xl border border-border bg-card p-4">
                <p className="text-sm font-semibold">
                  Send {formattedTotal} to:
                </p>
                <ul className="mt-3 space-y-2">
                  {country.momo.map((m) => (
                    <CopyRow key={m.label} label={m.label} value={m.value} />
                  ))}
                  <CopyRow label="Payment reference" value={reference} />
                </ul>
                <p className="mt-3 text-xs text-muted-foreground">
                  Use the reference above as the transfer note — payment is matched automatically.
                </p>
              </div>
            ) : null}

            {method === "paystack" && charge ? (
              <div className="space-y-2">
                {PAYSTACK_MODE === "test" ? (
                  <p className="rounded-2xl border border-gold/30 bg-gold/10 p-3 text-xs font-semibold">
                    Test mode: use a Paystack test card (4084 0840 8408 4081, any future expiry,
                    CVV 408) to run a full order end-to-end. No real money moves.
                  </p>
                ) : (
                  <p className="rounded-2xl border border-gold/30 bg-gold/10 p-3 text-xs font-semibold">
                    Card payments are launching soon. Your order is saved — pay now with Mobile
                    Money or finish on WhatsApp and we deliver right away.
                  </p>
                )}
                <Button
                  className="h-12 w-full text-base"
                  disabled={paying}
                  onClick={() => void payWithPaystack()}
                >
                  {paying ? "Opening secure checkout…" : `Pay ${charge.display} with Paystack`}
                </Button>
                {charge.converted ? (
                  <p className="text-xs text-muted-foreground">
                    {country.currency} is not charged directly by Paystack — your{" "}
                    {charge.localDisplay} order is converted to USD ({charge.display}) at an
                    indicative rate. International Visa / Mastercard accepted.
                  </p>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    Charged in {charge.currency}.{" "}
                    {charge.channels.includes("mobile_money")
                      ? "Pay with Mobile Money or card."
                      : "Visa / Mastercard accepted."}
                  </p>
                )}
              </div>
            ) : null}

            {method === "wallet" && isVendor ? (
              <Button asChild className="h-12 w-full text-base">
                <Link to="/vendor">Pay from agent wallet</Link>
              </Button>
            ) : null}

            <Button asChild variant="whatsapp" className="h-14 w-full text-base">
              <a href={waLink(message ?? "")} target="_blank" rel="noopener noreferrer">
                Complete Order on WhatsApp
              </a>
            </Button>

            <Button
              variant="outline"
              className="h-12 w-full text-base"
              onClick={() =>
                downloadReceiptPdf({
                  orderId: orderIdValue,
                  recipient: local,
                  item,
                  amount: formattedTotal,
                  country: `${country.flag} ${country.name}`,
                  date: new Date().toLocaleString(),
                  reference,
                })
              }
            >
              Download PDF Receipt
            </Button>

            <Button
              variant="outline"
              className="h-11 w-full"
              onClick={() => {
                onOpenChange(false);
                onReceipt({
                  orderId: orderIdValue,
                  recipient: local,
                  item,
                  amount: formattedTotal,
                  country: `${country.flag} ${country.name}`,
                  date: new Date().toLocaleString(),
                });
              }}
            >
              View digital receipt
            </Button>

            <Button asChild variant="outline" className="h-11 w-full">
              <Link to="/order/success" search={{ reference }}>
                Track payment confirmation
              </Link>
            </Button>

            <button
              type="button"
              onClick={() => setStep(2)}
              className="w-full text-sm text-muted-foreground underline-offset-4 hover:underline"
            >
              Change payment method
            </button>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
