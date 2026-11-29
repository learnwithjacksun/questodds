"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { HowPaying, PlanCard } from "@/components/dashboard/plan-card";
import { postJson } from "@/lib/http";
import { clearReference, readReference, saveReference } from "@/lib/payment-state";
import { VIP_PRICE_LABEL } from "@/lib/plan";
import type { Checkout } from "@/lib/sporty/schemas";

/**
 * Starts a payment and sends the user to the hosted checkout page, which shows the bank details.
 * Confirmation happens on the return page, never here.
 */
export function Upgrade({ active }: { active: boolean }) {
  // sessionStorage isn't available on the server, so the saved reference is read after mount.
  const [pending, setPending] = useState<string | null>(null);
  useEffect(() => {
    const t = setTimeout(() => setPending(readReference()), 0);
    return () => clearTimeout(t);
  }, []);

  const start = useMutation({
    mutationFn: () => postJson<Checkout>("/api/payment/initialize"),
    onSuccess: (data) => {
      if (!data.success || !data.checkoutUrl || !data.reference) {
        toast.error(data.error ?? "Couldn't start the payment.");
        return;
      }
      saveReference(data.reference);
      window.location.assign(data.checkoutUrl);
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const busy = start.isPending || start.isSuccess;

  return (
    <div className="qo-upgrade-grid">
      <PlanCard>
        <button type="button" className="qo-btn-primary qo-plan-cta" disabled={busy} onClick={() => start.mutate()}>
          {busy
            ? "Taking you to the payment page…"
            : active
              ? `Renew for ${VIP_PRICE_LABEL}`
              : `Pay ${VIP_PRICE_LABEL} by bank transfer`}
        </button>
        {pending && (
          <p className="qo-fine">
            Already sent a transfer?{" "}
            <Link href={`/dashboard/upgrade/return?reference=${encodeURIComponent(pending)}`}>I&apos;ve paid</Link>
            {" · "}
            <button type="button" className="qo-btn-ghost" onClick={() => (clearReference(), setPending(null))}>
              Forget it
            </button>
          </p>
        )}
      </PlanCard>
      <HowPaying />
    </div>
  );
}
