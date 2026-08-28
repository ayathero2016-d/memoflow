import { format } from "date-fns";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/access";
import { redirect } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ProfileForm } from "@/components/forms/profile-form";
import { ChangePasswordForm } from "@/components/forms/change-password-form";
import { Separator } from "@/components/ui/separator";

export const dynamic = "force-dynamic";

export default async function ProfilePage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");

  const profile = await prisma.user.findFirst({
    where: { id: user.id, organizationId: user.organizationId },
    select: {
      id: true,
      name: true,
      email: true,
      designation: true,
      role: true,
      isActive: true,
      createdAt: true,
      department: { select: { name: true } },
      organization: { select: { name: true, slug: true } },
    },
  });

  if (!profile) redirect("/login");

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Profile</h1>
        <p className="text-sm text-muted-foreground">
          Manage your account details and password.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Personal details</CardTitle>
          <CardDescription>
            Role, department, and account status are managed by your organization
            administrator.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1">
              <p className="text-xs text-muted-foreground">Account status</p>
              <Badge variant={profile.isActive ? "success" : "destructive"}>
                {profile.isActive ? "Active" : "Inactive"}
              </Badge>
            </div>
            <div className="space-y-1">
              <p className="text-xs text-muted-foreground">Role</p>
              <Badge variant={profile.role === "ORG_ADMIN" ? "default" : "secondary"}>
                {profile.role === "ORG_ADMIN" ? "Org Admin" : "Org Member"}
              </Badge>
            </div>
            <div className="space-y-1">
              <p className="text-xs text-muted-foreground">Member since</p>
              <p className="text-sm">
                {format(profile.createdAt, "MMM d, yyyy")}
              </p>
            </div>
          </div>

          <Separator />

          <ProfileForm
            initial={{
              name: profile.name,
              email: profile.email,
              designation: profile.designation,
            }}
            departmentName={profile.department?.name ?? null}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Change password</CardTitle>
          <CardDescription>
            Use a strong password you don&apos;t reuse elsewhere.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ChangePasswordForm />
        </CardContent>
      </Card>
    </div>
  );
}