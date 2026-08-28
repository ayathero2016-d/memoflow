import bcrypt from "bcryptjs";
import { randomBytes, createHash } from "crypto";

const BCRYPT_ROUNDS = 10;

export function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, BCRYPT_ROUNDS);
}

export function verifyPassword(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}

/**
 * Generate a raw password-reset token (shown to the user exactly once)
 * and return its SHA-256 hash for storage. We never store the raw token.
 */
export function generateResetToken(): {
  raw: string;
  hash: string;
  expiresAt: Date;
} {
  const raw = randomBytes(32).toString("hex");
  const hash = createHash("sha256").update(raw).digest("hex");
  const expiresAt = new Date(Date.now() + 60 * 60 * 1000); // 1 hour
  return { raw, hash, expiresAt };
}

export function hashResetToken(raw: string): string {
  return createHash("sha256").update(raw).digest("hex");
}

/**
 * Random strong temporary password for admin-created users / forced resets.
 * Meets the same policy as user-set passwords (upper, lower, digit, symbol).
 */
export function generateTemporaryPassword(): string {
  const upper = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const lower = "abcdefghijkmnpqrstuvwxyz";
  const digits = "23456789";
  const symbols = "!@#$%&*";
  const all = upper + lower + digits + symbols;
  const pick = (set: string, n: number) =>
    Array.from({ length: n }, () => set[randomBytes(1)[0] % set.length]).join("");
  const suffix = `T${randomBytes(2).toString("hex")}`;
  return `${pick(upper, 2)}${pick(lower, 4)}${pick(digits, 2)}${pick(symbols, 1)}${suffix}`;
}