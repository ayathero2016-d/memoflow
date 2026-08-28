import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/access";
import type { Memo, Organization, User } from "@prisma/client";

export const MEMO_ALLOWED_MIME = new Set([
  "text/plain",
  "text/markdown",
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.ms-powerpoint",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
  "application/zip",
]);

export const MEMO_MAX_FILE_SIZE = 10 * 1024 * 1024; // 10 MB
export const MEMO_MAX_FILES = 5;

/** The memo reference prefix used by an organization (settings.memoPrefix || slug). */
export function memoPrefix(org: Pick<Organization, "slug" | "settings">): string {
  try {
    const settings = org.settings ? (JSON.parse(org.settings) as { memoPrefix?: string }) : {};
    if (settings.memoPrefix?.trim()) return settings.memoPrefix.trim().toUpperCase();
  } catch {
    // fall through
  }
  return org.slug.toUpperCase();
}

/**
 * Next reference number for an organization: `PREFIX-YYYY-NNNNNN`.
 * Pure allocation based on a scoped count. Callers should retry once on a
 * unique-constraint race (P2002) — see createMemoReference in the memo route.
 */
export async function nextReferenceNumber(orgId: string): Promise<string> {
  const year = new Date().getFullYear();
  const prefix = await prisma.organization
    .findUnique({ where: { id: orgId }, select: { slug: true, settings: true } })
    .then((org) => (org ? memoPrefix(org) : "MEMO"));
  const seq = await prisma.memo.count({
    where: { organizationId: orgId, referenceNumber: { startsWith: `${prefix}-${year}-` } },
  });
  return `${prefix}-${year}-${(seq + 1).toString().padStart(6, "0")}`;
}

type PositionContext = { departmentId: string | null; memoAuthorId: string };

/**
 * Resolve a workflow template position to an active user of the organization.
 *
 * Resolution order:
 *   1. designation equals the position label (case-insensitive)
 *   2. designation contains the label
 *   3. special semantic keywords (CEO/Chief, Director, Finance, HR, Department Head)
 *   4. fallback: the first active ORG_ADMIN
 */
export async function resolvePositionAssignee(
  orgId: string,
  positionLabel: string,
  ctx: PositionContext
): Promise<User | null> {
  const label = positionLabel.toLowerCase();
  const active = await prisma.user.findMany({
    where: { organizationId: orgId, isActive: true },
    include: { department: { select: { id: true, name: true } } },
  });

  const byDesignation = (pred: (d: string) => boolean) =>
    active.find((u) => u.designation && pred(u.designation.toLowerCase()));

  // 1. exact designation match
  const exact = byDesignation((d) => d === label);
  if (exact) return exact;

  // 2. designation contains the full label
  const contains = byDesignation((d) => d.includes(label));
  if (contains) return contains;

  // 3. semantic keywords
  const inDept = (deptName: string) =>
    active.find(
      (u) => u.department && u.department.name.toLowerCase().includes(deptName)
    );

  if (label.includes("ceo") || label.includes("chief executive")) {
    const ceo = byDesignation((d) => d.startsWith("chief"));
    if (ceo) return ceo;
    const exec = byDesignation((d) => d.includes("executive"));
    if (exec) return exec;
  }
  if (label.includes("director")) {
    const dir = byDesignation((d) => d.includes("director"));
    if (dir) return dir;
  }
  if (label.includes("finance") || label.includes("accounts")) {
    const fin = byDesignation((d) => d.includes("finance") || d.includes("account"));
    if (fin) return fin;
    const finDept = inDept("finance");
    if (finDept) return finDept;
  }
  if (label.includes("hr") || label.includes("human resource")) {
    const hrDept = inDept("human resource");
    if (hrDept) return hrDept;
  }
  // "Department Head" → the memo department's manager (designation has manager/head) in the same dept
  if (label.includes("department head") || label.includes("manager")) {
    const sameDept =
      ctx.departmentId &&
      active.find(
        (u) =>
          u.departmentId === ctx.departmentId &&
          u.designation &&
          (u.designation.toLowerCase().includes("manager") ||
            u.designation.toLowerCase().includes("head") ||
            u.designation.toLowerCase().includes("lead"))
      );
    if (sameDept) return sameDept;
    const anyManager = active.find(
      (u) =>
        u.designation &&
        (u.designation.toLowerCase().includes("manager") ||
          u.designation.toLowerCase().includes("head"))
    );
    if (anyManager) return anyManager;
  }
  if (label === "author") {
    return active.find((u) => u.id === ctx.memoAuthorId) ??
      active.find((u) => u.designation?.toLowerCase().includes("manager")) ??
      null;
  }

  // 4. fallback: first active admin
  const admin = active.find((u) => u.role === "ORG_ADMIN");
  return admin ?? null;
}

/** Create workflow steps for a memo from a template and mark the first one active. */
export async function createWorkflowSteps(
  tx: Prisma.TransactionClient,
  memo: Pick<Memo, "id" | "organizationId" | "departmentId" | "authorId">,
  positions: { orderIndex: number; positionLabel: string }[]
): Promise<{ assigneeName: string }[]> {
  const resolved: { orderIndex: number; positionLabel: string; assignee: User }[] = [];
  for (const pos of positions) {
    const assignee = await resolvePositionAssignee(memo.organizationId, pos.positionLabel, {
      departmentId: memo.departmentId,
      memoAuthorId: memo.authorId,
    });
    if (!assignee) {
      throw new Error(
        `No assignee could be resolved for the workflow position “${pos.positionLabel}”. Please check your org's active users or the template.`
      );
    }
    resolved.push({ ...pos, assignee });
  }

  for (const r of resolved) {
    await tx.memoWorkflowStep.create({
      data: {
        memoId: memo.id,
        orderIndex: r.orderIndex,
        positionLabel: r.positionLabel,
        assignedUserId: r.assignee.id,
        status: r.orderIndex === 0 ? "ACTIVE" : "PENDING",
        comment: r.orderIndex === 0 ? "Awaiting action" : null,
        actionAt: r.orderIndex === 0 ? new Date() : null,
      },
    });
  }

  await tx.comment.create({
    data: {
      memoId: memo.id,
      authorId: memo.authorId,
      text: structuredPositionSummary(resolved.map((r) => r.positionLabel)),
      type: "GENERAL",
    },
  });

  return resolved.map((r) => ({ assigneeName: r.assignee.name }));
}

function structuredPositionSummary(positions: string[]): string {
  return `Workflow started — approval chain: ${positions.join(" → ")}.`;
}

/** Insert a notification row for a user (best-effort, non-blocking). */
export async function notify(
  userId: string,
  data: {
    type: "ASSIGNED_ACTION_NEEDED" | "APPROVED" | "REJECTED" | "CHANGES_REQUESTED" | "COMMENT_ADDED" | "RESUBMITTED" | "WORKFLOW_COMPLETED" | "MEMO_SUBMITTED";
    message: string;
    relatedMemoId?: string | null;
  }
) {
  try {
    await prisma.notification.create({
      data: {
        userId,
        type: data.type,
        message: data.message,
        relatedMemoId: data.relatedMemoId ?? null,
      },
    });
  } catch (err) {
    console.error("[notify] failed", err);
  }
}

/** Returns the authenticated user (throws UNAUTHENTICATED). */
export async function requireAuth() {
  const user = await getSessionUser();
  if (!user) throw new Error("UNAUTHENTICATED");
  return user;
}