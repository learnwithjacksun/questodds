/** Safe to import from client components: no secrets, no server-only code. */
export const SETTINGS_ID = "xixapay";

export const SECRET_FIELDS = ["apiKey", "secretKey", "webhookSecret"] as const;
export type SecretField = (typeof SECRET_FIELDS)[number];

export const DEFAULTS = {
  bankCode: "100004",
  phone: "08137411338",
  accountName: "Subwallet Telecom Limited",
  ttlMin: 60,
  apiUrl: "https://api.xixapay.com",
} as const;
