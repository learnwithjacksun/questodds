import { HugeiconsIcon } from "@hugeicons/react";
import { Alert02Icon, Loading03Icon } from "@hugeicons/core-free-icons";
import { CopyButton } from "@/components/dashboard/copy-button";
import { formatNaira } from "@/lib/plan";
import { SUPPORT_CONTACTS, paymentIssueMessage, whatsappLink } from "@/lib/support";

export type CheckoutPanelProps = {
  amount: number;
  account: { bankName: string; accountNumber: string; accountName: string };
  reference: string;
  /** Seconds until the account expires (0 once it has). */
  secondsLeft: number;
  /** Past the expiry, before the grace period ends: a late transfer can still be confirmed. */
  expired: boolean;
  /** Expiry and grace are both over: stop waiting. */
  finished: boolean;
  /** A check is running right now. */
  checking: boolean;
  /** Live status line under the buttons. */
  status: string;
  /** The last check couldn't be completed. */
  failed: boolean;
  onPaid: () => void;
  onNewPayment: () => void;
  newPaymentPending: boolean;
};

function clock(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

/** The one-time transfer details with copy buttons. Presentational: all logic lives in Upgrade. */
export function CheckoutPanel(p: CheckoutPanelProps) {
  return (
    <section className="qo-card qo-checkout" aria-label="Payment details">
      <div className="qo-checkout-head">
        <h3>Payment details</h3>
        <span className={`qo-pill${p.expired ? " is-warn" : ""}`}>
          {p.expired ? "Expired" : `Expires in ${clock(p.secondsLeft)}`}
        </span>
      </div>

      {p.expired ? (
        <div className="qo-notice-inline" role="alert">
          <HugeiconsIcon icon={Alert02Icon} size={18} aria-hidden="true" />
          <p>
            <strong>This account has expired. Do not transfer to it.</strong>{" "}
            {p.finished
              ? "If you already paid, contact support with the reference below."
              : "If you already sent the money, we'll keep checking for a couple more minutes."}
          </p>
        </div>
      ) : (
        <>
          <p className="qo-checkout-lead">
            Transfer exactly <strong>{formatNaira(p.amount)}</strong> to the account below. A different amount is
            held for manual review and will not activate automatically.
          </p>
          <p className="qo-fine">This account is only for this payment. Do not reuse it.</p>
        </>
      )}

      <div className="qo-rows">
        <div className="qo-kv">
          <span>Amount</span>
          <strong>{formatNaira(p.amount)}</strong>
          <CopyButton value={String(p.amount)} />
        </div>
        <div className="qo-kv">
          <span>Bank</span>
          <strong>{p.account.bankName}</strong>
        </div>
        <div className="qo-kv">
          <span>Account number</span>
          <strong className="qo-mono qo-acct">{p.account.accountNumber}</strong>
          <CopyButton value={p.account.accountNumber} />
        </div>
        <div className="qo-kv">
          <span>Account name</span>
          <strong>{p.account.accountName}</strong>
        </div>
        <div className="qo-kv">
          <span>Reference</span>
          <strong className="qo-mono qo-ref">{p.reference}</strong>
          <CopyButton value={p.reference} />
        </div>
      </div>

      <div className="qo-checkout-actions">
        {!p.finished && (
          <button type="button" className="qo-btn-primary qo-btn-sm" disabled={p.checking} onClick={p.onPaid}>
            {p.checking ? (
              <>
                <HugeiconsIcon icon={Loading03Icon} size={16} className="qo-spin" aria-hidden="true" />
                Checking…
              </>
            ) : (
              "I have paid"
            )}
          </button>
        )}
        {p.expired && (
          <button type="button" className="qo-btn-ghost" disabled={p.newPaymentPending} onClick={p.onNewPayment}>
            {p.newPaymentPending ? "Preparing…" : "Start a new payment"}
          </button>
        )}
      </div>

      <p className={`qo-fine${p.failed ? " qo-field-error" : ""}`} role="status" aria-live="polite">
        {p.status}
      </p>

      <div className="qo-help">
        <span>Paid but not confirmed after a few minutes?</span>
        <div className="qo-help-links">
          {SUPPORT_CONTACTS.map((c) => (
            <a
              key={c.number}
              href={whatsappLink(c.number, paymentIssueMessage(p.reference))}
              target="_blank"
              rel="noopener noreferrer"
            >
              WhatsApp {c.name}
            </a>
          ))}
        </div>
      </div>
    </section>
  );
}
