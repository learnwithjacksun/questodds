import { Suspense } from "react";
import { PageHead, Skeleton } from "@/components/dashboard/ui";
import { PaymentSettingsForm } from "@/components/admin/payment-settings-form";
import { requireAdmin } from "@/lib/auth/require-admin";
import { encryptionReady } from "@/lib/config-crypto";
import { getSettingsView } from "@/lib/admin/payment-settings";

async function SettingsBody() {
  await requireAdmin();
  const view = await getSettingsView();
  return <PaymentSettingsForm view={view} canSave={encryptionReady()} />;
}

export default function AdminSettingsPage() {
  return (
    <>
      <PageHead title="Payment" accent="settings">
        Credentials for the payment provider. They are encrypted before they are stored and are never shown again.
      </PageHead>
      <Suspense fallback={<Skeleton height={420} />}>
        <SettingsBody />
      </Suspense>
    </>
  );
}
