import "server-only";
import type { Collection } from "mongodb";
import { connectDB } from "@/lib/db";
import { SETTINGS_ID, type SecretField } from "@/lib/admin/payment-defaults";

export type SettingsDoc = {
  _id: string;
  apiKey?: string;
  secretKey?: string;
  webhookSecret?: string;
  apiKeyHint?: string;
  secretKeyHint?: string;
  webhookSecretHint?: string;
  businessId?: string;
  bankCode?: string;
  phone?: string;
  accountName?: string;
  ttlMin?: number;
  apiUrl?: string;
  updatedAt?: Date;
  updatedBy?: string;
};

/** The `settings` collection. The dashboard is the only reader and writer of the payment document. */
export async function settingsCollection(): Promise<Collection<SettingsDoc>> {
  const db = (await connectDB()).connection.db;
  if (!db) throw new Error("Database not ready");
  return db.collection<SettingsDoc>("settings");
}

/** What the admin page may see: plain fields and hints only, never a secret or its ciphertext. */
export type SettingsView = {
  hints: Record<SecretField, string | null>;
  businessId: string;
  bankCode: string;
  phone: string;
  accountName: string;
  ttlMin: number;
  apiUrl: string;
  configured: boolean;
  updatedAt: string | null;
  updatedBy: string | null;
};

export async function getSettingsView(): Promise<SettingsView> {
  const doc = await (await settingsCollection()).findOne({ _id: SETTINGS_ID });
  return {
    hints: {
      apiKey: doc?.apiKey ? (doc.apiKeyHint ?? "") : null,
      secretKey: doc?.secretKey ? (doc.secretKeyHint ?? "") : null,
      webhookSecret: doc?.webhookSecret ? (doc.webhookSecretHint ?? "") : null,
    },
    businessId: doc?.businessId ?? "",
    bankCode: doc?.bankCode ?? "",
    phone: doc?.phone ?? "",
    accountName: doc?.accountName ?? "",
    ttlMin: doc?.ttlMin ?? 0,
    apiUrl: doc?.apiUrl ?? "",
    configured: !!(doc?.apiKey && doc?.secretKey && doc?.businessId),
    updatedAt: doc?.updatedAt ? doc.updatedAt.toISOString() : null,
    updatedBy: doc?.updatedBy ?? null,
  };
}
