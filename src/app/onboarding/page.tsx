import { redirect } from "next/navigation";
import { TenantStatus } from "@prisma/client";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { canAccessPools } from "@/lib/rbac";
import { AppShell } from "@/components/AppShell";
import {
  OnboardingDraftList,
  type OnboardingDraftRow,
} from "@/components/OnboardingDraftList";

export default async function OnboardingPage({
  searchParams,
}: {
  searchParams: Promise<{ tenantId?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!canAccessPools(user.role)) redirect("/fleet");

  const { tenantId } = await searchParams;
  if (tenantId) {
    redirect(`/onboarding/${encodeURIComponent(tenantId)}`);
  }

  const drafts = await prisma.tenant.findMany({
    where: { status: TenantStatus.DRAFT },
    include: {
      _count: { select: { sppgs: true, users: true } },
    },
    orderBy: { updatedAt: "desc" },
  });

  const initialDrafts: OnboardingDraftRow[] = drafts.map((d) => ({
    id: d.id,
    code: d.code,
    name: d.name,
    onboardingStep: d.onboardingStep,
    picName: d.picName,
    city: d.city,
    sppgCount: d._count.sppgs,
    userCount: d._count.users,
    updatedAt: d.updatedAt.toISOString(),
  }));

  return (
    <AppShell user={user}>
      <OnboardingDraftList
        initialDrafts={initialDrafts}
        isSuperadmin={user.role === "superadmin"}
      />
    </AppShell>
  );
}
