import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { prisma } from "@/lib/prisma";
import { verifyPassword } from "@/lib/password";
import { loginSchema } from "@/lib/validations";
import type { UserRole } from "@prisma/client";

export const { handlers, auth, signIn, signOut } = NextAuth({
  session: { strategy: "jwt" },
  pages: {
    signIn: "/login",
  },
  trustHost: true,
  providers: [
    Credentials({
      name: "credentials",
      credentials: {
        orgSlug: { label: "Organization", type: "text" },
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        const parsed = loginSchema.safeParse(credentials);
        if (!parsed.success) return null;

        const { orgSlug, email, password } = parsed.data;

        // Look up the organization by slug (tenant resolution), then the user
        // strictly within that organization — cross-tenant login is impossible.
        const organization = await prisma.organization.findUnique({
          where: { slug: orgSlug.toLowerCase() },
        });
        if (!organization) return null;

        const user = await prisma.user.findFirst({
          where: {
            organizationId: organization.id,
            email: email.toLowerCase(),
          },
        });
        if (!user) return null;

        if (!user.isActive) return null;

        const valid = await verifyPassword(password, user.passwordHash);
        if (!valid) return null;

        return {
          id: user.id,
          name: user.name,
          email: user.email,
          image: null,
          organizationId: user.organizationId,
          role: user.role as UserRole,
          departmentId: user.departmentId,
          designation: user.designation,
        };
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user, trigger, session }) {
      if (user) {
        token.userId = user.id;
        token.organizationId = user.organizationId;
        token.role = user.role;
        token.departmentId = user.departmentId;
        token.designation = user.designation;
        token.name = user.name;
        token.email = user.email;
      }
      if (trigger === "update" && session) {
        if (session.user?.name) token.name = session.user.name;
        if (session.user?.email) token.email = session.user.email;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.userId as string;
        session.user.organizationId = token.organizationId as string;
        session.user.role = token.role as UserRole;
        session.user.departmentId = (token.departmentId as string | null) ?? null;
        session.user.designation = (token.designation as string | null) ?? null;
      }
      return session;
    },
  },
});