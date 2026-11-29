import type { Metadata } from "next";
import { PaymentReturn } from "@/components/dashboard/payment-return";
import { PageHead } from "@/components/dashboard/ui";
import { requireUser } from "@/lib/auth/current-user";

export const metadata: Metadata = { title: "Payment – Quest Codes" };

/**
 * Where the hosted checkout sends the user back. Only `reference` is read; the `status` and `sig`
 * in the query string are ignored because a redirect is not proof of payment.
 */
export default async function PaymentReturnPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  await requireUser();
  const raw = (await searchParams).reference;
  const reference = (Array.isArray(raw) ? raw[0] : raw)?.slice(0, 200) || undefined;

  return (
    <>
      <PageHead title="Payment" accent="status">
        We confirm your transfer with the bank before unlocking VIP.
      </PageHead>
      <section className="qo-dash-section">
        <PaymentReturn reference={reference} />
      </section>
    </>
  );
}
