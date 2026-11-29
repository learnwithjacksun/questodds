"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { HugeiconsIcon } from "@hugeicons/react";
import { Alert02Icon, CheckmarkCircle02Icon, Loading03Icon } from "@hugeicons/core-free-icons";
import { getJson, postJson } from "@/lib/http";
import { classifyPayment, clearReference, readReference, saveReference } from "@/lib/payment-state";
import { SUPPORT_CONTACTS, paymentIssueMessage, whatsappLink } from "@/lib/support";
import type { Checkout, PaymentCheck } from "@/lib/sporty/schemas";

const POLL_MS = 4000;
const MAX_POLLS = 150; // about 10 minutes

/**
 * Landing page after the hosted RESIV checkout. The redirect's query string (status, sig) is never
 * used: the outcome always comes from our verify route, which asks the backend.
 */
export function PaymentReturn({ reference: fromQuery }: { reference?: string }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  // Read after mount: sessionStorage doesn't exist on the server.
  const [reference, setReference] = useState<string | null>(fromQuery ?? null);
  const [ready, setReady] = useState(!!fromQuery);
  useEffect(() => {
    if (fromQuery) return;
    const t = setTimeout(() => {
      setReference(readReference());
      setReady(true);
    }, 0);
    return () => clearTimeout(t);
  }, [fromQuery]);

  const check = useQuery({
    queryKey: ["payment-verify", reference],
    queryFn: () => getJson<PaymentCheck>(`/api/payment/${encodeURIComponent(reference ?? "")}`),
    enabled: !!reference,
    retry: false,
    refetchOnWindowFocus: true,
    refetchInterval: (q) => {
      const phase = classifyPayment(q.state.data);
      if (phase !== "pending") return false;
      return q.state.dataUpdateCount + q.state.errorUpdateCount >= MAX_POLLS ? false : POLL_MS;
    },
  });

  const phase = classifyPayment(check.data);
  const state = queryClient.getQueryState(["payment-verify", reference]);
  const gaveUp = phase === "pending" && (state?.dataUpdateCount ?? 0) + (state?.errorUpdateCount ?? 0) >= MAX_POLLS;

  // The webhook may credit before verify notices: the subscription is a second signal.
  const sub = useQuery({
    queryKey: ["subscription", "return", reference],
    queryFn: () => getJson<{ active?: boolean }>("/api/subscription"),
    enabled: !!reference && phase === "pending" && !gaveUp,
    retry: false,
    refetchInterval: POLL_MS * 2,
  });
  const activeByWebhook = phase === "pending" && sub.data?.active === true && !!check.data?.subscription?.active;
  const paid = phase === "paid" || activeByWebhook;

  useEffect(() => {
    if (!paid) return;
    clearReference();
    void queryClient.invalidateQueries({ queryKey: ["subscription"] });
    router.refresh();
  }, [paid, queryClient, router]);

  const retry = useMutation({
    mutationFn: () => postJson<Checkout>("/api/payment/initialize"),
    onSuccess: (data) => {
      if (!data.checkoutUrl || !data.reference) {
        toast.error("Couldn't start a new payment.");
        return;
      }
      saveReference(data.reference);
      window.location.assign(data.checkoutUrl);
    },
    onError: (err: Error) => toast.error(err.message),
  });

  if (!ready) return <Notice busy>Loading…</Notice>;
  if (!reference) {
    return (
      <Notice>
        <p>We couldn&apos;t find a payment to check.</p>
        <Link href="/dashboard/upgrade" className="qo-btn-ghost">
          Back to Upgrade
        </Link>
      </Notice>
    );
  }

  if (paid) {
    const sub2 = check.data?.subscription;
    return (
      <div className="qo-card qo-notice is-ok" role="status">
        <HugeiconsIcon icon={CheckmarkCircle02Icon} size={22} aria-hidden="true" />
        <div>
          <p>
            Payment confirmed.
            {sub2?.expDate ? ` VIP active until ${sub2.expDate}.` : ""} You can now generate codes.
          </p>
          <Link href="/dashboard" className="qo-btn-primary qo-btn-sm">
            Go to dashboard
          </Link>
        </div>
      </div>
    );
  }

  if (phase === "held") {
    return (
      <div className="qo-card qo-notice" role="alert">
        <HugeiconsIcon icon={Alert02Icon} size={22} aria-hidden="true" />
        <div>
          <p>
            We received your payment but need to review it. Please do not pay again. Contact support with
            reference <strong className="qo-mono">{reference}</strong>.
          </p>
          <SupportLinks reference={reference} />
        </div>
      </div>
    );
  }

  if (phase === "retry") {
    const why =
      check.data?.status === "expired"
        ? "This payment expired before the transfer arrived."
        : check.data?.status === "cancelled"
          ? "This payment was cancelled."
          : "This payment didn't go through.";
    return (
      <div className="qo-card qo-notice" role="alert">
        <HugeiconsIcon icon={Alert02Icon} size={22} aria-hidden="true" />
        <div>
          <p>{why} If you already sent money, contact support before trying again.</p>
          <button type="button" className="qo-btn-primary qo-btn-sm" disabled={retry.isPending} onClick={() => retry.mutate()}>
            {retry.isPending ? "Preparing…" : "Try again"}
          </button>
          <SupportLinks reference={reference} />
        </div>
      </div>
    );
  }

  return (
    <div className="qo-card qo-notice" role="status" aria-live="polite">
      <HugeiconsIcon icon={Loading03Icon} size={22} className={gaveUp ? undefined : "qo-spin"} aria-hidden="true" />
      <div>
        <p>
          {gaveUp
            ? "We still haven't confirmed your transfer. If you've paid, check back in a few minutes: your access unlocks automatically."
            : "Waiting for your transfer to be confirmed. This page updates by itself."}
        </p>
        {check.isError && <p className="qo-fine">Couldn&apos;t reach the payment service. We&apos;ll keep trying.</p>}
        {gaveUp && (
          <button type="button" className="qo-btn-ghost" onClick={() => void check.refetch()}>
            Check again
          </button>
        )}
        <SupportLinks reference={reference} />
      </div>
    </div>
  );
}

function Notice({ children, busy }: { children: React.ReactNode; busy?: boolean }) {
  return (
    <div className="qo-card qo-notice" role="status">
      {busy && <HugeiconsIcon icon={Loading03Icon} size={22} className="qo-spin" aria-hidden="true" />}
      <div>{children}</div>
    </div>
  );
}

function SupportLinks({ reference }: { reference: string }) {
  return (
    <div className="qo-help">
      <span>Need help?</span>
      <div className="qo-help-links">
        {SUPPORT_CONTACTS.map((c) => (
          <a key={c.number} href={whatsappLink(c.number, paymentIssueMessage(reference))} target="_blank" rel="noopener noreferrer">
            WhatsApp {c.name}
          </a>
        ))}
      </div>
    </div>
  );
}
