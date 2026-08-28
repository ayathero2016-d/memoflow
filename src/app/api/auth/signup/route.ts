import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { hashPassword } from "@/lib/password";
import { signupSchema } from "@/lib/validations";

export const runtime = "nodejs";

/** Creates a new tenant and its initial organization administrator. */
export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = signupSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid registration details" },
        { status: 400 }
      );
    }

    const { organizationName, orgSlug, name, email, password } = parsed.data;
    const normalizedEmail = email.toLowerCase();
    const passwordHash = await hashPassword(password);

    const organization = await prisma.$transaction(async (tx) => {
      const created = await tx.organization.create({
        data: {
          name: organizationName,
          slug: orgSlug,
          users: {
            create: {
              name,
              email: normalizedEmail,
              passwordHash,
              role: "ORG_ADMIN",
            },
          },
        },
      });

      await tx.auditLog.create({
        data: {
          organizationId: created.id,
          eventType: "organization.created",
          description: `organization “${created.name}” was registered`,
        },
      });
      return created;
    });

    return NextResponse.json(
      {
        message: "Your organization and administrator account are ready. Please sign in.",
        orgSlug: organization.slug,
      },
      { status: 201 }
    );
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return NextResponse.json(
        { error: "That organization identifier is already in use." },
        { status: 409 }
      );
    }
    console.error("[signup]", error);
    return NextResponse.json({ error: "Could not create the organization." }, { status: 500 });
  }
}
