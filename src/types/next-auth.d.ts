import type { UserRole } from "@prisma/client";
import type { DefaultSession } from "next-auth";

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      organizationId: string;
      role: UserRole;
      departmentId: string | null;
      designation: string | null;
    } & DefaultSession["user"];
  }

  interface User {
    organizationId?: string;
    role?: UserRole;
    departmentId?: string | null;
    designation?: string | null;
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    userId?: string;
    organizationId?: string;
    role?: UserRole;
    departmentId?: string | null;
    designation?: string | null;
  }
}