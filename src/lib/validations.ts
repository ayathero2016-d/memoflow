import { z } from "zod";

export const PASSWORD_RULE =
  /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/;

export const loginSchema = z.object({
  orgSlug: z
    .string()
    .trim()
    .min(1, "Organization is required")
    .max(50, "Organization is too long"),
  email: z.string().trim().email("Enter a valid email"),
  password: z.string().min(1, "Password is required"),
});

const passwordSchema = z
  .string()
  .min(8, "Password must be at least 8 characters")
  .regex(/[a-z]/, "Password must contain a lowercase letter")
  .regex(/[A-Z]/, "Password must contain an uppercase letter")
  .regex(/\d/, "Password must contain a number")
  .regex(/[^A-Za-z0-9]/, "Password must contain a special character");

export const signupSchema = z
  .object({
    organizationName: z
      .string()
      .trim()
      .min(2, "Organization name must be at least 2 characters")
      .max(100, "Organization name is too long"),
    orgSlug: z
      .string()
      .trim()
      .toLowerCase()
      .min(3, "Organization identifier must be at least 3 characters")
      .max(50, "Organization identifier is too long")
      .regex(/^[a-z0-9-]+$/, "Use lowercase letters, numbers, and hyphens only"),
    name: z
      .string()
      .trim()
      .min(2, "Your name must be at least 2 characters")
      .max(100, "Your name is too long"),
    email: z.string().trim().email("Enter a valid email"),
    password: passwordSchema,
    confirmPassword: z.string().min(1, "Confirm your password"),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "Current password is required"),
    newPassword: passwordSchema,
    confirmPassword: z.string().min(1, "Confirm your new password"),
  })
  .refine((d) => d.newPassword === d.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

export const forgotPasswordSchema = z.object({
  orgSlug: z.string().trim().min(1, "Organization is required"),
  email: z.string().trim().email("Enter a valid email"),
});

export const resetPasswordSchema = z
  .object({
    token: z.string().min(1, "Token is required"),
    password: passwordSchema,
    confirmPassword: z.string().min(1, "Confirm your new password"),
  })
  .refine((d) => d.password === d.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

export const updateProfileSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Name must be at least 2 characters")
    .max(100, "Name is too long"),
  email: z.string().trim().email("Enter a valid email"),
  designation: z.string().trim().max(100, "Designation is too long").optional(),
  departmentId: z.string().optional(),
});

export const updateOrgSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Organization name must be at least 2 characters")
    .max(100, "Organization name is too long"),
  contactInfo: z.string().trim().max(500, "Contact info is too long").optional(),
  logoUrl: z.string().trim().max(500, "Logo URL is too long").optional(),
});

export const departmentSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Department name must be at least 2 characters")
    .max(100, "Department name is too long"),
  description: z.string().trim().max(500, "Description is too long").optional(),
});

export const adminRoleSchema = z.enum(["ORG_ADMIN", "USER"]);

export const adminCreateUserSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Name must be at least 2 characters")
    .max(100, "Name is too long"),
  email: z.string().trim().email("Enter a valid email"),
  designation: z.string().trim().max(100, "Designation is too long").optional(),
  departmentId: z.string().trim().optional(),
  role: adminRoleSchema,
  isActive: z.boolean().default(true),
});

export const adminUpdateUserSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Name must be at least 2 characters")
    .max(100, "Name is too long"),
  email: z.string().trim().email("Enter a valid email"),
  designation: z.string().trim().max(100, "Designation is too long").optional(),
  departmentId: z.string().trim().optional(),
  role: adminRoleSchema,
  isActive: z.boolean(),
});

export const memoPrioritySchema = z.enum(["NORMAL", "HIGH", "URGENT"]);

export const memoDraftSchema = z.object({
  id: z.string().optional(),
  subject: z
    .string()
    .trim()
    .min(3, "Subject must be at least 3 characters")
    .max(200, "Subject is too long"),
  body: z.string().trim().min(1, "Memo body is required"),
  departmentId: z.string().trim().optional(),
  categoryId: z.string().trim().optional(),
  priority: memoPrioritySchema.default("NORMAL"),
});

export const memoSubmitSchema = memoDraftSchema.extend({
  workflowTemplateId: z.string().trim().min(1, "Choose an approval workflow."),
});

export const delegationSchema = z
  .object({
    delegateUserId: z.string().trim().min(1, "Choose a delegate"),
    startDate: z.string().refine((v) => !Number.isNaN(Date.parse(v)), {
      message: "Invalid start date",
    }),
    endDate: z.string().refine((v) => !Number.isNaN(Date.parse(v)), {
      message: "Invalid end date",
    }),
    reason: z.string().trim().max(500, "Reason is too long").optional(),
  })
  .refine((d) => Date.parse(d.endDate) > Date.parse(d.startDate), {
    message: "End date must be after the start date",
    path: ["endDate"],
  });

export type LoginInput = z.infer<typeof loginSchema>;
