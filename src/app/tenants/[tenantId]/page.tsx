import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { loadTenantWizardData } from "@/lib/tenant-wizard-loader";
import { AppShell } from "@/components/AppShell";
import { TenantWizard } from "@/components/TenantWizard";

export default async function TenantDetailPage({
  params,
}: {
  params: Promise<{ tenantId: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role !== "superadmin") redirect("/fleet");

  const { tenantId } = await params;
  const data = await loadTenantWizardData(tenantId, user);
  if (!data) notFound();

  return (
    <AppShell user={user}>
      <TenantWizard
        mode="view"
        isSuperadmin={true}
        initialTenant={data.initialTenant}
        initialSppgs={data.initialSppgs}
        initialUsers={data.initialUsers}
      />
    </AppShell>
  );
}
