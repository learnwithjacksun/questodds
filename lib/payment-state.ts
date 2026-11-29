import type { PaymentCheck } from "@/lib/sporty/schemas";

export type PaymentPhase = "paid" | "pending" | "retry" | "held";

const RETRY = new Set(["expired", "cancelled", "failed"]);
const HELD = new Set(["amount_mismatch", "underpaid", "overpaid", "late", "needs_review"]);

/** Turns the verify response into what the UI should show. Unknown states count as pending. */
export function classifyPayment(check: Pick<PaymentCheck, "status" | "held"> | undefined): PaymentPhase {
  if (!check) return "pending";
  if (check.status === "paid") return "paid";
  if (check.held || HELD.has(check.status)) return "held";
  if (RETRY.has(check.status)) return "retry";
  return "pending";
}

/** The reference of a payment started in this browser, kept so the return page can recover it. */
export const REFERENCE_KEY = "qo-payment-ref-v2";

export function saveReference(reference: string) {
  try {
    sessionStorage.setItem(REFERENCE_KEY, reference);
  } catch {
    /* storage blocked */
  }
}
export function readReference(): string | null {
  try {
    return sessionStorage.getItem(REFERENCE_KEY);
  } catch {
    return null;
  }
}
export function clearReference() {
  try {
    sessionStorage.removeItem(REFERENCE_KEY);
  } catch {
    /* ignore */
  }
}
