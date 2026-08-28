import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/access";
import { AppSidebar } from "@/components/layout/app-sidebar";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getSessionUser();

  // Authoritative server-side auth guard (the proxy is only a UX nicety).
  if (!user) redirect("/login");

  const organization = await prisma.organization.findUnique({
    where: { id: user.organizationId },
    select: { id: true, name: true, slug: true, logoUrl: true },
  });

  const department = user.departmentId
    ? await prisma.department.findUnique({
        where: { id: user.departmentId },
        select: { id: true, name: true },
      })
    : null;

  return (
    <div className="flex min-h-screen w-full">
      <AppSidebar
        organizationName={organization?.name ?? "Organization"}
        organizationSlug={organization?.slug ?? ""}
        userName={user.name ?? "User"}
        userEmail={user.email ?? ""}
        userRole={user.role}
        userDepartment={department?.name ?? null}
      />
      <div className="flex min-w-0 flex-1 flex-col">
        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8">{children}</main>
      </div>
    </div>
  );
}