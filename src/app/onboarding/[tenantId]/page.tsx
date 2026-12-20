import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { canAccessPools } from "@/lib/rbac";
import { loadTenantWizardData } from "@/lib/tenant-wizard-loader";
import { AppShell } from "@/components/AppShell";
import { TenantWizard } from "@/components/TenantWizard";

export default async function OnboardingTenantEditPage({
  params,
}: {
  params: Promise<{ tenantId: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!canAccessPools(user.role)) redirect("/fleet");

  const { tenantId } = await params;
  const data = await loadTenantWizardData(tenantId, user);
  if (!data) notFound();

  return (
    <AppShell user={user}>
      <TenantWizard
        mode="edit"
        isSuperadmin={user.role === "superadmin"}
        initialTenant={data.initialTenant}
        initialSppgs={data.initialSppgs}
        initialUsers={data.initialUsers}
      />
    </AppShell>
  );
}
