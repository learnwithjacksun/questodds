import { checkoutSchema, type Checkout, type PaymentCheck } from "@/lib/sporty/schemas";

export type PaymentPhase = "paid" | "pending" | "expired" | "unknown";

/** Turns the verify response into what the UI should show. Anything unrecognised is "unknown". */
export function classifyPayment(check: Pick<PaymentCheck, "status"> | undefined): PaymentPhase {
  if (!check) return "pending";
  switch (check.status) {
    case "paid":
    case "pending":
    case "expired":
      return check.status;
    default:
      return "unknown";
  }
}

/** Keep polling this long after the account's expiry: banks can be slow to report a transfer. */
export const GRACE_MS = 2 * 60_000;

/** A checkout that is still worth showing: the account has a valid expiry that hasn't passed the grace. */
export function isResumable(checkout: Checkout, now: number): boolean {
  const end = Date.parse(checkout.virtualAccount?.expiresAt ?? "");
  return Number.isFinite(end) && now < end + GRACE_MS;
}

/* sessionStorage, keyed by user so one person's payment never shows for another on a shared tab. */
const key = (userId: string) => `qo-checkout-v3:${userId}`;

export function saveCheckout(userId: string, checkout: Checkout) {
  try {
    sessionStorage.setItem(key(userId), JSON.stringify(checkout));
  } catch {
    /* storage blocked */
  }
}
export function readCheckout(userId: string): Checkout | null {
  try {
    const raw = sessionStorage.getItem(key(userId));
    if (!raw) return null;
    const parsed = checkoutSchema.safeParse(JSON.parse(raw));
    return parsed.success && parsed.data.reference && parsed.data.virtualAccount ? parsed.data : null;
  } catch {
    return null;
  }
}
export function clearCheckout(userId: string) {
  try {
    sessionStorage.removeItem(key(userId));
  } catch {
    /* ignore */
  }
}
