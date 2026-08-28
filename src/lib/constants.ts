import type { MemoStatus, MemoPriority, WorkflowStepStatus } from "@prisma/client";

export const STATUS_META: Record<
  MemoStatus,
  { label: string; variant: "default" | "secondary" | "destructive" | "success" | "warning" | "info" | "outline" }
> = {
  DRAFT: { label: "Draft", variant: "secondary" },
  SUBMITTED: { label: "Submitted", variant: "info" },
  PENDING_REVIEW: { label: "Pending review", variant: "warning" },
  PENDING_APPROVAL: { label: "Pending approval", variant: "warning" },
  CHANGES_REQUESTED: { label: "Changes requested", variant: "info" },
  REJECTED: { label: "Rejected", variant: "destructive" },
  APPROVED: { label: "Approved", variant: "success" },
  CANCELLED: { label: "Cancelled", variant: "outline" },
};

export const PRIORITY_META: Record<
  MemoPriority,
  { label: string; variant: "default" | "destructive" | "warning" | "info" | "secondary" | "success" | "outline" }
> = {
  NORMAL: { label: "Normal", variant: "secondary" },
  HIGH: { label: "High", variant: "warning" },
  URGENT: { label: "Urgent", variant: "destructive" },
};

export const STEP_STATUS_META: Record<
  WorkflowStepStatus,
  { label: string; variant: "default" | "secondary" | "destructive" | "success" | "warning" | "info" | "outline" }
> = {
  PENDING: { label: "Pending", variant: "secondary" },
  ACTIVE: { label: "In progress", variant: "warning" },
  APPROVED: { label: "Approved", variant: "success" },
  REJECTED: { label: "Rejected", variant: "destructive" },
  CHANGES_REQUESTED: { label: "Changes requested", variant: "info" },
  SKIPPED: { label: "Skipped", variant: "outline" },
};

export const AUDIT_LABELS: Record<string, string> = {
  "user.login": "signed in",
  "user.logout": "signed out",
  "user.created": "created a user account",
  "user.updated": "updated a user account",
  "user.deactivated": "deactivated a user",
  "user.activated": "activated a user",
  "organization.updated": "updated organization settings",
  "memo.created": "created a memo",
  "memo.updated": "updated a memo",
  "memo.submitted": "submitted a memo",
  "memo.cancelled": "cancelled a memo",
  "workflow.assigned": "assigned a workflow step",
  "comment.added": "commented on a memo",
  "workflow.approved": "approved a workflow step",
  "workflow.rejected": "rejected a memo",
  "workflow.change_requested": "requested changes on a memo",
  "memo.resubmitted": "resubmitted a memo",
  "attachment.uploaded": "uploaded an attachment",
  "attachment.deleted": "deleted an attachment",
  "workflow.completed": "completed a workflow",
  "department.created": "created a department",
  "department.updated": "updated a department",
  "department.deactivated": "deactivated a department",
  "department.activated": "reactivated a department",
  "user.password_reset": "reset a user's password",
  "delegation.created": "created a delegation",
  "delegation.ended": "ended a delegation",
  "category.created": "created a category",
  "category.updated": "updated a category",
  "template.created": "created a workflow template",
  "template.updated": "updated a workflow template",
};