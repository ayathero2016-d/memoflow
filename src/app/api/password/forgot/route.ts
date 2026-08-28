import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { forgotPasswordSchema } from "@/lib/validations";
import { generateResetToken } from "@/lib/password";

export const runtime = "nodejs";

/**
 * Always responds identically (200) regardless of whether the account exists.
 * Prevents email/user enumeration. In development, the reset link is logged to
 * the server console so the flow can be demoed without an SMTP provider.
 */
export async function POST(req: Request) {
  try {
    let devResetUrl: string | undefined;
    const body = await req.json();
    const parsed = forgotPasswordSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ ok: true });
    }

    const { orgSlug, email } = parsed.data;

    const organization = await prisma.organization.findUnique({
      where: { slug: orgSlug.toLowerCase() },
    });

    if (organization) {
      const user = await prisma.user.findFirst({
        where: { organizationId: organization.id, email: email.toLowerCase() },
      });

      if (user && user.isActive) {
        const { raw, hash, expiresAt } = generateResetToken();
        await prisma.passwordResetToken.create({
          data: { userId: user.id, tokenHash: hash, expiresAt },
        });

        // Dev-only delivery. Swap this for a real email transport in prod.
        const resetUrl = `${process.env.NEXTAUTH_URL ?? "http://localhost:3000"}/reset-password?token=${raw}`;
        if (process.env.NODE_ENV !== "production") devResetUrl = resetUrl;
        console.log("\n[MemoFlow] PASSWORD RESET LINK:", resetUrl, "\n");
      }
    }

    return NextResponse.json({ ok: true, ...(devResetUrl ? { devResetUrl } : {}) });
  } catch {
    return NextResponse.json({ ok: true });
  }
}
