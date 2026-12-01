"use client";

import { useActionState } from "react";
import { savePaymentSettings, type SaveState } from "@/app/admin/settings/actions";
import { DEFAULTS, type SecretField } from "@/lib/admin/payment-defaults";
import type { SettingsView } from "@/lib/admin/payment-settings";

const SECRETS: { name: SecretField; label: string; help?: string }[] = [
  { name: "apiKey", label: "API key" },
  { name: "secretKey", label: "Secret key" },
  { name: "webhookSecret", label: "Webhook secret", help: "Optional. Leave unset to reuse the secret key." },
];

export function PaymentSettingsForm({ view, canSave }: { view: SettingsView; canSave: boolean }) {
  const [state, action, pending] = useActionState<SaveState, FormData>(savePaymentSettings, null);

  return (
    <form action={action} className="qo-card qo-admin-form" autoComplete="off">
      <h3>
        Xixapay credentials{" "}
        <span className={`qo-pill${view.configured ? "" : " is-warn"}`}>
          {view.configured ? "Configured" : "Not configured"}
        </span>
      </h3>

      {!canSave && (
        <p className="qo-field-error" role="alert">
          CONFIG_ENCRYPTION_KEY is missing or invalid on the server, so saving is disabled.
        </p>
      )}

      {SECRETS.map((s) => (
        <label key={s.name} className="qo-admin-field">
          <span>{s.label}</span>
          <input
            className="qo-input"
            type="password"
            name={s.name}
            maxLength={250}
            autoComplete="new-password"
            placeholder={view.hints[s.name] !== null ? `••••${view.hints[s.name]} (leave blank to keep)` : "not set"}
          />
          {s.help && <small className="qo-fine">{s.help}</small>}
        </label>
      ))}
      {view.hints.webhookSecret !== null && (
        <label className="qo-admin-check">
          <input type="checkbox" name="clearWebhookSecret" /> Remove the webhook secret (reuse the secret key)
        </label>
      )}

      <label className="qo-admin-field">
        <span>Business ID</span>
        <input className="qo-input" name="businessId" defaultValue={view.businessId} maxLength={250} />
      </label>
      <label className="qo-admin-field">
        <span>Bank code</span>
        <input className="qo-input" name="bankCode" defaultValue={view.bankCode} placeholder={DEFAULTS.bankCode} maxLength={250} />
      </label>
      <label className="qo-admin-field">
        <span>Phone</span>
        <input className="qo-input" name="phone" defaultValue={view.phone} placeholder={DEFAULTS.phone} maxLength={250} />
      </label>
      <label className="qo-admin-field">
        <span>Account name</span>
        <input className="qo-input" name="accountName" defaultValue={view.accountName} placeholder={DEFAULTS.accountName} maxLength={250} />
      </label>
      <label className="qo-admin-field">
        <span>Account lifetime (minutes)</span>
        <input
          className="qo-input"
          name="ttlMin"
          inputMode="numeric"
          defaultValue={view.ttlMin || ""}
          placeholder={String(DEFAULTS.ttlMin)}
        />
      </label>
      <label className="qo-admin-field">
        <span>API URL</span>
        <input className="qo-input" name="apiUrl" defaultValue={view.apiUrl} placeholder={DEFAULTS.apiUrl} maxLength={250} />
      </label>

      <p className="qo-fine">
        Changes reach the payment backend within about 1 minute. If you change the webhook secret, update the
        payment forwarder as well.
        {view.updatedAt && ` Last saved ${new Date(view.updatedAt).toUTCString()} by ${view.updatedBy ?? "unknown"}.`}
      </p>

      <button type="submit" className="qo-btn-primary qo-btn-sm" disabled={pending || !canSave}>
        {pending ? "Saving…" : "Save settings"}
      </button>
      {state && (
        <p className={state.ok ? "qo-fine" : "qo-field-error"} role="status" aria-live="polite">
          {state.message}
        </p>
      )}
    </form>
  );
}
