import { prisma } from "@/lib/prisma";

// Audit event types (Appendix D). Stored as strings for flexibility while
// keeping a canonical vocabulary.
export const AUDIT = {
  LOGIN: "user.login",
  LOGOUT: "user.logout",
  USER_CREATED: "user.created",
  USER_UPDATED: "user.updated",
  USER_DEACTIVATED: "user.deactivated",
  USER_ACTIVATED: "user.activated",
  ORG_UPDATED: "organization.updated",
  MEMO_CREATED: "memo.created",
  MEMO_UPDATED: "memo.updated",
  MEMO_SUBMITTED: "memo.submitted",
  MEMO_CANCELLED: "memo.cancelled",
  WORKFLOW_ASSIGNED: "workflow.assigned",
  COMMENT_ADDED: "comment.added",
  APPROVAL: "workflow.approved",
  REJECTION: "workflow.rejected",
  CHANGE_REQUEST: "workflow.change_requested",
  RESUBMISSION: "memo.resubmitted",
  ATTACHMENT_UPLOADED: "attachment.uploaded",
  ATTACHMENT_DELETED: "attachment.deleted",
  WORKFLOW_COMPLETED: "workflow.completed",
  DEPARTMENT_CREATED: "department.created",
  DEPARTMENT_UPDATED: "department.updated",
  DEPARTMENT_DEACTIVATED: "department.deactivated",
  DEPARTMENT_ACTIVATED: "department.activated",
  USER_PASSWORD_RESET: "user.password_reset",
  DELEGATION_CREATED: "delegation.created",
  DELEGATION_ENDED: "delegation.ended",
  CATEGORY_CREATED: "category.created",
  CATEGORY_UPDATED: "category.updated",
  TEMPLATE_CREATED: "template.created",
  TEMPLATE_UPDATED: "template.updated",
} as const;

type AuditEvent = (typeof AUDIT)[keyof typeof AUDIT];

interface AuditParams {
  organizationId: string;
  eventType: AuditEvent | string;
  actorUserId?: string | null;
  targetEntity?: string | null;
  targetEntityId?: string | null;
  description: string;
}

/** Append an entry to the organization audit log. */
export async function writeAuditLog(params: AuditParams) {
  return prisma.auditLog.create({
    data: {
      organizationId: params.organizationId,
      eventType: params.eventType,
      actorUserId: params.actorUserId ?? null,
      targetEntity: params.targetEntity ?? null,
      targetEntityId: params.targetEntityId ?? null,
      description: params.description,
    },
  });
}