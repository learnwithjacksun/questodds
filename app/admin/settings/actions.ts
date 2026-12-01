"use server";

import { revalidatePath } from "next/cache";
import { actorOf, requireAdmin } from "@/lib/auth/require-admin";
import { audit } from "@/lib/admin/audit";
import { encryptSecret, encryptionReady } from "@/lib/config-crypto";
import { SECRET_FIELDS, SETTINGS_ID } from "@/lib/admin/payment-defaults";
import { settingsCollection } from "@/lib/admin/payment-settings";

export type SaveState = { ok: boolean; message: string } | null;

const MAX = 250;

function text(form: FormData, name: string): string {
  const v = form.get(name);
  return typeof v === "string" ? v.trim() : "";
}

export async function savePaymentSettings(_prev: SaveState, form: FormData): Promise<SaveState> {
  const staff = await requireAdmin();
  if (!encryptionReady()) {
    return { ok: false, message: "CONFIG_ENCRYPTION_KEY is missing or invalid on the server. Nothing was saved." };
  }

  const $set: Record<string, unknown> = {};
  const $unset: Record<string, ""> = {};
  const changed: string[] = [];

  // Secrets are write-only: a blank field keeps what is stored.
  for (const name of SECRET_FIELDS) {
    const value = text(form, name);
    if (value.length > MAX) return { ok: false, message: `${name} is too long.` };
    if (value) {
      $set[name] = encryptSecret(value);
      $set[`${name}Hint`] = value.slice(-4);
      changed.push(name);
    }
  }
  if (form.get("clearWebhookSecret") === "on" && !text(form, "webhookSecret")) {
    $unset.webhookSecret = "";
    $unset.webhookSecretHint = "";
    changed.push("webhookSecret:cleared");
  }

  // Plain fields: blank means "unset", so the backend uses its default.
  for (const name of ["businessId", "bankCode", "phone", "accountName", "apiUrl"] as const) {
    const value = text(form, name);
    if (value.length > MAX) return { ok: false, message: `${name} is too long.` };
    if (value) $set[name] = value;
    else $unset[name] = "";
  }
  const apiUrl = text(form, "apiUrl");
  if (apiUrl) {
    try {
      if (new URL(apiUrl).protocol !== "https:") throw new Error("not https");
    } catch {
      return { ok: false, message: "API URL must be a valid https URL." };
    }
  }
  const ttl = text(form, "ttlMin");
  if (ttl) {
    const n = Number(ttl);
    if (!Number.isInteger(n) || n < 5 || n > 1440) {
      return { ok: false, message: "Account lifetime must be a whole number of minutes between 5 and 1440." };
    }
    $set.ttlMin = n;
  } else {
    $unset.ttlMin = "";
  }

  $set.updatedAt = new Date();
  $set.updatedBy = staff.email;

  const update: Record<string, unknown> = { $set };
  if (Object.keys($unset).length) update.$unset = $unset;

  const col = await settingsCollection();
  await col.updateOne({ _id: SETTINGS_ID }, update as never, { upsert: true });

  // Field names only, never the values.
  await audit({
    actor: actorOf(staff),
    action: "settings.payment.update",
    targetType: "setting",
    targetId: SETTINGS_ID,
    meta: { secretsChanged: changed },
  });
  revalidatePath("/admin/settings");
  return { ok: true, message: "Saved. The payment backend picks this up within about 1 minute." };
}
