import { redirect } from "next/navigation";
import { requireOrgAdmin } from "@/lib/access";
import { AdminNav } from "@/components/admin/admin-nav";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireOrgAdmin().catch(() => null);
  if (!user || user.role !== "ORG_ADMIN") redirect("/dashboard");

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Administration</h1>
        <p className="text-sm text-muted-foreground">
          Manage your organization, departments, users, and security settings.
        </p>
      </div>

      <AdminNav />

      {children}
    </div>
  );
}