import crypto from "node:crypto";
import { decryptSecret } from "@/lib/config-crypto";
import { DEFAULTS, SETTINGS_ID } from "@/lib/admin/payment-defaults";
import { settingsCollection } from "@/lib/admin/payment-settings";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PATH = "/api/internal/payment-config";
const NO_STORE = { "Cache-Control": "no-store, max-age=0", Pragma: "no-cache" };

// Header: "t=<unix>,v1=<hex>", where v1 = HMAC-SHA256(SERVICE_SHARED_SECRET, "<t>.GET.<path>").
function signatureValid(header: string | null): boolean {
  const secret = process.env.SERVICE_SHARED_SECRET ?? "";
  if (secret.length < 32 || !header) return false;
  const parts: Record<string, string> = {};
  for (const p of header.split(",")) {
    const i = p.indexOf("=");
    if (i > 0) parts[p.slice(0, i).trim()] = p.slice(i + 1).trim();
  }
  const t = Number(parts.t);
  if (!Number.isInteger(t) || Math.abs(Date.now() / 1000 - t) > 300) return false; // 5-minute window
  const expected = crypto.createHmac("sha256", secret).update(`${t}.GET.${PATH}`).digest("hex");
  const given = parts.v1 ?? "";
  return expected.length === given.length && crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(given));
}

// Tiny per-IP limiter: max 30 requests a minute.
const hits = new Map<string, number[]>();
function limited(ip: string): boolean {
  const now = Date.now();
  const arr = (hits.get(ip) ?? []).filter((x) => now - x < 60_000);
  arr.push(now);
  hits.set(ip, arr);
  if (hits.size > 500) for (const [k, v] of hits) if (v.every((x) => now - x >= 60_000)) hits.delete(k);
  return arr.length > 30;
}

/**
 * Machine-only: the payment backend fetches its decrypted credentials here. No user session, no CORS
 * headers. Never log the headers, the decrypted values or the body.
 */
export async function GET(req: Request) {
  if (!process.env.CONFIG_ENCRYPTION_KEY || !process.env.SERVICE_SHARED_SECRET) {
    return Response.json({ success: false }, { status: 503, headers: NO_STORE });
  }
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  if (limited(ip)) return Response.json({ success: false }, { status: 429, headers: NO_STORE });
  if (!signatureValid(req.headers.get("x-service-signature"))) {
    return Response.json({ success: false }, { status: 401, headers: NO_STORE });
  }

  const doc = await (await settingsCollection()).findOne({ _id: SETTINGS_ID });
  if (!doc) return Response.json({ success: true, xixapay: { configured: false } }, { headers: NO_STORE });

  let apiKey = "";
  let secretKey = "";
  let webhookSecret = "";
  try {
    apiKey = doc.apiKey ? decryptSecret(doc.apiKey) : "";
    secretKey = doc.secretKey ? decryptSecret(doc.secretKey) : "";
    webhookSecret = doc.webhookSecret ? decryptSecret(doc.webhookSecret) : "";
  } catch {
    // Wrong key or a tampered value: report "not configured", never the error details.
    return Response.json({ success: true, xixapay: { configured: false } }, { headers: NO_STORE });
  }

  return Response.json(
    {
      success: true,
      xixapay: {
        configured: !!(apiKey && secretKey && doc.businessId),
        apiUrl: doc.apiUrl ?? DEFAULTS.apiUrl,
        apiKey,
        secretKey,
        webhookSecret,
        businessId: doc.businessId,
        bankCode: doc.bankCode ?? DEFAULTS.bankCode,
        phone: doc.phone ?? DEFAULTS.phone,
        accountName: doc.accountName ?? DEFAULTS.accountName,
        ttlMin: doc.ttlMin ?? DEFAULTS.ttlMin,
      },
    },
    { headers: NO_STORE },
  );
}
