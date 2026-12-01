"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { HugeiconsIcon } from "@hugeicons/react";
import { CheckmarkCircle02Icon } from "@hugeicons/core-free-icons";
import { CheckoutPanel } from "@/components/dashboard/checkout-panel";
import { HowPaying, PlanCard } from "@/components/dashboard/plan-card";
import { getJson, postJson } from "@/lib/http";
import {
  GRACE_MS,
  classifyPayment,
  clearCheckout,
  isResumable,
  readCheckout,
  saveCheckout,
} from "@/lib/payment-state";
import { VIP_PRICE_LABEL, VIP_PRICE_NGN } from "@/lib/plan";
import type { Checkout, PaymentCheck, SubscriptionStatus } from "@/lib/sporty/schemas";

const POLL_MS = 4000;
/** "I have paid" can't be tapped again for a few seconds. */
const TAP_COOLDOWN_MS = 5000;

/**
 * Starts a payment, shows the one-time transfer account and waits for the bank. VIP is only ever
 * unlocked by the backend after the provider confirms the exact amount; this component just watches
 * the verify and subscription endpoints.
 */
export function Upgrade({ active, userId }: { active: boolean; userId: string }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  // Captured once: after payment the page refreshes and `active` flips, which must not matter here.
  const [wasActive] = useState(active);

  const [checkout, setCheckout] = useState<Checkout | null>(null);
  const [now, setNow] = useState(0);
  const [coolingDown, setCoolingDown] = useState(false);
  const [tapped, setTapped] = useState(false);
  const [done, setDone] = useState(false);

  // sessionStorage isn't available on the server, so resume after mount.
  useEffect(() => {
    const t = setTimeout(() => {
      const saved = readCheckout(userId);
      if (saved && isResumable(saved, Date.now())) setCheckout(saved);
      else if (saved) clearCheckout(userId);
      setNow(Date.now());
    }, 0);
    return () => clearTimeout(t);
  }, [userId]);

  // One clock for the countdown and the expiry checks.
  useEffect(() => {
    if (!checkout) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [checkout]);

  const reference = checkout?.reference;
  const account = checkout?.virtualAccount;
  const expiresAtMs = account ? Date.parse(account.expiresAt) : NaN;
  const expiredByClock = Number.isFinite(expiresAtMs) && now >= expiresAtMs;
  const finished = Number.isFinite(expiresAtMs) && now >= expiresAtMs + GRACE_MS;
  const secondsLeft = Number.isFinite(expiresAtMs) ? Math.max(0, Math.ceil((expiresAtMs - now) / 1000)) : 0;

  const start = useMutation({
    mutationFn: () => postJson<Checkout>("/api/payment/initialize"),
    onSuccess: (data) => {
      if (!data.success || !data.reference || !data.virtualAccount) {
        toast.error(data.error ?? "Couldn't start the payment. Try again.");
        return;
      }
      saveCheckout(userId, data);
      setTapped(false);
      setNow(Date.now());
      setCheckout(data);
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const watching = !!reference && !done && !finished;

  // Read-only check of this payment, repeated until it is paid, expired or the grace period ends.
  const verify = useQuery({
    queryKey: ["payment-verify", reference],
    queryFn: () => getJson<PaymentCheck>(`/api/payment/${encodeURIComponent(reference ?? "")}`),
    enabled: watching,
    retry: false,
    refetchOnWindowFocus: true,
    refetchInterval: POLL_MS,
  });

  // The webhook may unlock VIP before verify notices, so the subscription is a second signal.
  const sub = useQuery({
    queryKey: ["subscription", "upgrade", reference],
    queryFn: () => getJson<SubscriptionStatus>("/api/subscription"),
    enabled: watching,
    retry: false,
    refetchInterval: POLL_MS,
  });

  const phase = classifyPayment(verify.data);
  const subscription = verify.data?.subscription ?? sub.data;
  const subActive = !!subscription && ("unavailable" in subscription ? !subscription.unavailable : true) && subscription.active;
  // For a renewal the user is already VIP, so only the payment check can confirm it.
  const paid = phase === "paid" || (!wasActive && subActive);
  const backendExpired = phase === "expired";

  useEffect(() => {
    if (!paid || done) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-way latch when the payment is confirmed
    setDone(true);
    clearCheckout(userId);
    toast.success("Payment confirmed. Your VIP is active.");
    void queryClient.invalidateQueries({ queryKey: ["subscription"] });
    router.refresh();
  }, [paid, done, userId, queryClient, router]);

  // "I have paid": one extra check per tap.
  function checkNow() {
    setTapped(true);
    setCoolingDown(true);
    setTimeout(() => setCoolingDown(false), TAP_COOLDOWN_MS);
    void verify.refetch();
  }

  function newPayment() {
    clearCheckout(userId);
    setCheckout(null);
    queryClient.removeQueries({ queryKey: ["payment-verify", reference] });
    start.mutate();
  }

  if (done) {
    const detail = subscription?.expDate
      ? ` VIP active until ${subscription.expDate} (${subscription.daysLeft} day${subscription.daysLeft === 1 ? "" : "s"}).`
      : "";
    return (
      <div className="qo-card qo-notice is-ok" role="status">
        <HugeiconsIcon icon={CheckmarkCircle02Icon} size={22} aria-hidden="true" />
        <p>
          {verify.data?.alreadyCredited ? "Your payment is already applied." : "Payment confirmed."}
          {detail} You can now generate codes from the Generate page.
        </p>
      </div>
    );
  }

  const expired = expiredByClock || backendExpired;
  const checking = verify.isFetching && coolingDown;
  const failed = !expired && (verify.isError || phase === "unknown");

  const status = failed
    ? "We couldn't check the payment just now. We'll keep trying, or tap I have paid to retry."
    : finished
      ? "Nothing received before the account expired. If you already paid, contact support with the reference."
      : expired
        ? "Expired. We'll keep checking briefly in case your bank was slow."
        : tapped && !verify.isFetching
          ? "We haven't received it yet. Bank transfers can take a minute. We'll keep checking."
          : "Waiting for your transfer… checking automatically every few seconds.";

  return (
    <div className="qo-upgrade-grid">
      <PlanCard>
        {checkout ? (
          <p className="qo-plan-note">Payment started. Send {VIP_PRICE_LABEL} using the details shown.</p>
        ) : (
          <button
            type="button"
            className="qo-btn-primary qo-plan-cta"
            disabled={start.isPending}
            onClick={() => start.mutate()}
          >
            {start.isPending
              ? "Preparing payment…"
              : active
                ? `Renew for ${VIP_PRICE_LABEL}`
                : `Pay ${VIP_PRICE_LABEL} by bank transfer`}
          </button>
        )}
      </PlanCard>

      {checkout && account && reference ? (
        <CheckoutPanel
          amount={checkout.amount ?? VIP_PRICE_NGN}
          account={account}
          reference={reference}
          secondsLeft={secondsLeft}
          expired={expired}
          finished={finished}
          checking={checking}
          status={status}
          failed={failed}
          onPaid={checkNow}
          onNewPayment={newPayment}
          newPaymentPending={start.isPending}
        />
      ) : (
        <HowPaying />
      )}
    </div>
  );
}
