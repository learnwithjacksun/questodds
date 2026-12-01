import "server-only";
import crypto from "node:crypto";

/**
 * Signs a request to the payment/code backend so it can tell the call came from this dashboard.
 * Header: "t=<unix>,v1=<hex>", where v1 = HMAC-SHA256(SERVICE_SHARED_SECRET,
 * "<t>.<METHOD>.<path>.<sha256 hex of the raw body>"). The backend holds the same secret.
 */
export function signServiceRequest(method: string, path: string, rawBody: string): string {
  const secret = process.env.SERVICE_SHARED_SECRET ?? "";
  if (secret.length < 32) throw new Error("SERVICE_SHARED_SECRET is missing or shorter than 32 characters");
  const t = Math.floor(Date.now() / 1000);
  const bodyHash = crypto.createHash("sha256").update(rawBody).digest("hex");
  const v1 = crypto.createHmac("sha256", secret).update(`${t}.${method.toUpperCase()}.${path}.${bodyHash}`).digest("hex");
  return `t=${t},v1=${v1}`;
}
