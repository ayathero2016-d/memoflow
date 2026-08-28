import { prisma } from "@/lib/prisma";
import { requireOrgAdmin } from "@/lib/access";
import { OrgSettingsForm } from "@/components/admin/org-settings-form";

export const dynamic = "force-dynamic";

export default async function AdminSettingsPage() {
  const admin = await requireOrgAdmin();

  const organization = await prisma.organization.findUnique({
    where: { id: admin.organizationId },
    select: {
      id: true,
      name: true,
      slug: true,
      logoUrl: true,
      contactInfo: true,
      createdAt: true,
    },
  });

  if (!organization) {
    return (
      <p className="text-sm text-muted-foreground">Organization not found.</p>
    );
  }

  return (
    <OrgSettingsForm
      organization={{
        ...organization,
        createdAt: organization.createdAt.toISOString(),
      }}
    />
  );
}