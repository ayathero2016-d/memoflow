import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

const BCRYPT_ROUNDS = 10;

async function hash(plain: string) {
  return bcrypt.hash(plain, BCRYPT_ROUNDS);
}

const ORG_PASSWORD = "Member@123";
const ADMIN_PASSWORD = "Admin@123";

async function main() {
  console.log("Clearing existing data…");

  await prisma.memoWorkflowStep.deleteMany();
  await prisma.memoVersion.deleteMany();
  await prisma.comment.deleteMany();
  await prisma.attachment.deleteMany();
  await prisma.notification.deleteMany();
  await prisma.delegation.deleteMany();
  await prisma.memo.deleteMany();
  await prisma.auditLog.deleteMany();
  await prisma.workflowTemplatePosition.deleteMany();
  await prisma.workflowTemplate.deleteMany();
  await prisma.memoCategory.deleteMany();
  await prisma.passwordResetToken.deleteMany();
  await prisma.user.deleteMany();
  await prisma.department.deleteMany();
  await prisma.organization.deleteMany();

  // -------------------------------------------------------------------------
  // Organization 1 — Acme Corporation
  // -------------------------------------------------------------------------
  console.log("Seeding Acme Corporation…");

  const acme = await prisma.organization.create({
    data: {
      name: "Acme Corporation",
      slug: "acme",
      contactInfo: "Level 5, Gulshan 2, Dhaka 1212, Bangladesh",
      settings: JSON.stringify({ timezone: "UTC+6", memoPrefix: "ACME" }),
    },
  });

  const acmeDeptNames = [
    ["Engineering", "Product and platform engineering"],
    ["Finance", "Budgeting, accounting and financial control"],
    ["Marketing", "Brand, campaigns and communications"],
    ["Human Resources", "People operations and administration"],
    ["Executive", "Directorate and executive leadership"],
  ];

  const acmeDepts: Record<string, string> = {};
  for (const [name, desc] of acmeDeptNames) {
    const dept = await prisma.department.create({
      data: { organizationId: acme.id, name, description: desc },
    });
    acmeDepts[name] = dept.id;
  }

  const acmeUsers = await Promise.all(
    (
      [
        ["Anika Rahman", "admin@acme.com", ADMIN_PASSWORD, "ORG_ADMIN", "Human Resources", "HR Administrator"],
        ["Arif Chowdhury", "arif@acme.com", ORG_PASSWORD, "USER", "Engineering", "Software Engineer"],
        ["Bob Hasan", "bob@acme.com", ORG_PASSWORD, "USER", "Engineering", "Engineering Manager"],
        ["Carol Ahmed", "carol@acme.com", ORG_PASSWORD, "USER", "Finance", "Finance Analyst"],
        ["David Karim", "david@acme.com", ORG_PASSWORD, "USER", "Executive", "Director of Operations"],
        ["Eva Siddique", "eva@acme.com", ORG_PASSWORD, "USER", "Executive", "Chief Executive Officer"],
      ] as const
    ).map(async ([name, email, pw, role, dept, designation]) => ({
      name,
      email,
      role,
      designation,
      departmentId: acmeDepts[dept],
      passwordHash: await hash(pw),
    }))
  );

  // create
  const acmeUserRows: Record<string, { id: string }> = {};
  for (const u of acmeUsers) {
    const created = await prisma.user.create({
      data: {
        organizationId: acme.id,
        name: u.name,
        email: u.email,
        passwordHash: u.passwordHash,
        role: u.role as "ORG_ADMIN" | "USER",
        designation: u.designation,
        departmentId: u.departmentId,
      },
    });
    acmeUserRows[u.email] = created;
  }

  const arif = acmeUserRows["arif@acme.com"];
  const bob = acmeUserRows["bob@acme.com"];
  const carol = acmeUserRows["carol@acme.com"];
  const david = acmeUserRows["david@acme.com"];
  const eva = acmeUserRows["eva@acme.com"];

  // Categories
  const acmeCategories = await Promise.all(
    (
      [
        ["Budget & Finance", "Financial requests and budget approvals"],
        ["Policy & Procedure", "Organizational policy changes"],
        ["Project Proposal", "New projects and initiatives"],
        ["Staffing", "Hiring, leave and people decisions"],
      ] as const
    ).map(([name, description]) =>
      prisma.memoCategory.create({
        data: { organizationId: acme.id, name, description },
      })
    )
  );

  const [budgetCat, policyCat, projectCat] = acmeCategories;

  // Workflow template
  const standardTemplate = await prisma.workflowTemplate.create({
    data: {
      organizationId: acme.id,
      name: "Standard Approval Chain",
      description: "Dept Head → Finance → Director → CEO",
      positions: {
        create: [
          { orderIndex: 0, positionLabel: "Department Head" },
          { orderIndex: 1, positionLabel: "Finance" },
          { orderIndex: 2, positionLabel: "Director" },
          { orderIndex: 3, positionLabel: "CEO" },
        ],
      },
    },
  });

  // Reference number helper
  const year = new Date().getFullYear();
  let seq = 1;
  function ref() {
    const n = String(seq++).padStart(6, "0");
    return `ACME-${year}-${n}`;
  }

  // Common step-builder helper
  async function addSteps(
    memoId: string,
    assignees: { user: { id: string }; position: string }[],
    state: Record<number, { status: string; comment?: string }>
  ) {
    for (let i = 0; i < assignees.length; i++) {
      const st = state[i] ?? { status: "PENDING" };
      const actionAt =
        st.status === "ACTIVE" ||
        st.status === "APPROVED" ||
        st.status === "REJECTED" ||
        st.status === "CHANGES_REQUESTED"
          ? new Date()
          : null;
      await prisma.memoWorkflowStep.create({
        data: {
          memoId,
          orderIndex: i,
          positionLabel: assignees[i].position,
          assignedUserId: assignees[i].user.id,
          status: st.status as never,
          comment: st.comment ?? null,
          actionAt,
        },
      });
    }
  }

  // 1) DRAFT — no workflow steps yet
  await prisma.memo.create({
    data: {
      organizationId: acme.id,
      referenceNumber: ref(),
      subject: "Proposal: Adopt Git-based CI/CD Pipeline",
      body: "This memo proposes adopting a Git-based CI/CD pipeline for our engineering team to cut release times from two weeks to under a day.\n\nHighlights:\n- Automated builds and tests for every pull request\n- One-click production deploys with rollback\n- Estimated tooling cost: $2,400 / year",
      authorId: arif.id,
      departmentId: acmeDepts["Engineering"],
      categoryId: projectCat.id,
      priority: "HIGH",
      status: "DRAFT",
    },
  });

  // 2) SUBMITTED — step 1 (Bob) active
  const memo2 = await prisma.memo.create({
    data: {
      organizationId: acme.id,
      referenceNumber: ref(),
      subject: "Request: Laptop Upgrade for QA Team",
      body: "The QA team is hitting performance ceilings on 2019-era laptops. This memo requests an upgrade for six test engineers to 32 GB RAM machines.\n\nEstimated cost: $9,000.",
      authorId: arif.id,
      departmentId: acmeDepts["Engineering"],
      categoryId: budgetCat.id,
      priority: "NORMAL",
      status: "SUBMITTED",
      submittedAt: new Date(Date.now() - 3 * 86400000),
    },
  });
  await addSteps(memo2.id, [
    { user: bob, position: "Department Head" },
    { user: carol, position: "Finance" },
    { user: david, position: "Director" },
    { user: eva, position: "CEO" },
  ], { 0: { status: "ACTIVE", comment: "Awaiting review" } });

  // 3) PENDING_REVIEW — Bob approved, Carol active
  const memo3 = await prisma.memo.create({
    data: {
      organizationId: acme.id,
      referenceNumber: ref(),
      subject: "Budget Request: Cloud Infrastructure Expansion",
      body: "Our cloud spend is projected to grow 40% this year as we onboard new customers. This budget request covers additional compute, storage, and support.\n\nRequested: $48,000 for FY",
      authorId: arif.id,
      departmentId: acmeDepts["Engineering"],
      categoryId: budgetCat.id,
      priority: "HIGH",
      status: "PENDING_REVIEW",
      submittedAt: new Date(Date.now() - 12 * 86400000),
    },
  });
  await addSteps(memo3.id, [
    { user: bob, position: "Department Head" },
    { user: carol, position: "Finance" },
    { user: david, position: "Director" },
    { user: eva, position: "CEO" },
  ], {
    0: { status: "APPROVED", comment: "Approved — team validated the capacity numbers." },
    1: { status: "ACTIVE", comment: "Awaiting finance review" },
  });

  // 4) PENDING_APPROVAL — Eva (CEO) active
  const memo4 = await prisma.memo.create({
    data: {
      organizationId: acme.id,
      referenceNumber: ref(),
      subject: "Vendor Onboarding Policy Update",
      body: "This memo updates the vendor onboarding procedure to include mandatory security vetting within 30 days of engagement.\n\nPlease approve to make the new policy effective next quarter.",
      authorId: carol.id,
      departmentId: acmeDepts["Finance"],
      categoryId: policyCat.id,
      priority: "URGENT",
      status: "PENDING_APPROVAL",
      submittedAt: new Date(Date.now() - 20 * 86400000),
    },
  });
  await addSteps(memo4.id, [
    { user: bob, position: "Department Head" },
    { user: carol, position: "Finance" },
    { user: david, position: "Director" },
    { user: eva, position: "CEO" },
  ], {
    0: { status: "APPROVED", comment: "Agreed with scope." },
    1: { status: "APPROVED", comment: "Finance concurs; no budget impact." },
    2: { status: "APPROVED", comment: "Reasonable. Recommend approval." },
    3: { status: "ACTIVE", comment: "Awaiting CEO approval" },
  });

  // 5) APPROVED — full chain approved
  const memo5 = await prisma.memo.create({
    data: {
      organizationId: acme.id,
      referenceNumber: ref(),
      subject: "Remote Work Policy Amendment",
      body: "Effective next month, employees may work remotely up to three days per week with manager approval, provided deliverables and attendance standards are met.",
      authorId: bob.id,
      departmentId: acmeDepts["Human Resources"],
      categoryId: policyCat.id,
      priority: "NORMAL",
      status: "APPROVED",
      submittedAt: new Date(Date.now() - 35 * 86400000),
      finalizedAt: new Date(Date.now() - 28 * 86400000),
    },
  });
  await addSteps(memo5.id, [
    { user: bob, position: "Department Head" },
    { user: carol, position: "Finance" },
    { user: david, position: "Director" },
    { user: eva, position: "CEO" },
  ], {
    0: { status: "APPROVED", comment: "Approved." },
    1: { status: "APPROVED", comment: "No cost impact." },
    2: { status: "APPROVED", comment: "Supports the change." },
    3: { status: "APPROVED", comment: "Approved. Well done team." },
  });

  // 6) REJECTED — Carol rejected
  const memo6 = await prisma.memo.create({
    data: {
      organizationId: acme.id,
      referenceNumber: ref(),
      subject: "Request: New Office Furniture for 3rd Floor",
      body: "Requesting A-grade ergonomic furniture for the 3rd floor workstation area.\n\nEstimated cost: $15,000 across 20 workstations.",
      authorId: arif.id,
      departmentId: acmeDepts["Engineering"],
      categoryId: budgetCat.id,
      priority: "NORMAL",
      status: "REJECTED",
      submittedAt: new Date(Date.now() - 18 * 86400000),
      finalizedAt: new Date(Date.now() - 15 * 86400000),
    },
  });
  await addSteps(memo6.id, [
    { user: bob, position: "Department Head" },
    { user: carol, position: "Finance" },
    { user: david, position: "Director" },
    { user: eva, position: "CEO" },
  ], {
    0: { status: "APPROVED", comment: "Needs are legitimate." },
    1: { status: "REJECTED", comment: "Rejected — this purchase is deferred to the next fiscal cycle; the current budget revision does not cover furniture." },
  });

  // 7) CHANGES_REQUESTED — David requested changes
  const memo7 = await prisma.memo.create({
    data: {
      organizationId: acme.id,
      referenceNumber: ref(),
      subject: "Quarterly Team Offsite Proposal",
      body: "Proposal for a two-day quarterly engineering offsite at Cox's Bazar for 25 engineers.\n\nDraft budget: $18,000.",
      authorId: bob.id,
      departmentId: acmeDepts["Engineering"],
      categoryId: projectCat.id,
      priority: "HIGH",
      status: "CHANGES_REQUESTED",
      submittedAt: new Date(Date.now() - 10 * 86400000),
    },
  });
  await addSteps(memo7.id, [
    { user: bob, position: "Department Head" },
    { user: carol, position: "Finance" },
    { user: david, position: "Director" },
    { user: eva, position: "CEO" },
  ], {
    0: { status: "APPROVED", comment: "Approved." },
    1: { status: "APPROVED", comment: "Budget looks reasonable." },
    2: { status: "CHANGES_REQUESTED", comment: "Please split the budget into accommodation vs. transport and confirm the hotel's cancellation policy before I forward to the CEO." },
  });

  // 8) CANCELLED
  await prisma.memo.create({
    data: {
      organizationId: acme.id,
      referenceNumber: ref(),
      subject: "Request: Additional Monitor for Support Desk",
      body: "Requesting one additional 27\" monitor for the support desk.",
      authorId: arif.id,
      departmentId: acmeDepts["Engineering"],
      categoryId: budgetCat.id,
      priority: "NORMAL",
      status: "CANCELLED",
    },
  });

  // Memo versions for the changes-requested memo
  await prisma.memoVersion.createMany({
    data: [
      {
        memoId: memo7.id,
        version: 1,
        contentSnapshot: "Proposal for a two-day quarterly engineering offsite at Cox's Bazar for 25 engineers.\n\nDraft budget: $18,000.",
        editorId: bob.id,
        note: "Initial draft",
      },
    ],
  });

  // Comments on the active/pending memos
  await prisma.comment.createMany({
    data: [
      { memoId: memo2.id, authorId: arif.id, text: "Please prioritize this before the end of the month.", type: "GENERAL" },
      { memoId: memo3.id, authorId: bob.id, text: "Capacity numbers were pulled from the latest cloud bill — please verify against Q3 projections.", type: "APPROVAL" },
      { memoId: memo5.id, authorId: eva.id, text: "Great initiative. Communicate the policy to all teams.", type: "APPROVAL" },
    ],
  });

  // Audit log trail
  const auditNow = Date.now();
  await prisma.auditLog.createMany({
    data: [
      {
        organizationId: acme.id,
        eventType: "user.login",
        actorUserId: arif.id,
        targetEntity: "User",
        targetEntityId: arif.id,
        description: "signed in",
        createdAt: new Date(auditNow - 3600 * 1000),
      },
      {
        organizationId: acme.id,
        eventType: "memo.submitted",
        actorUserId: arif.id,
        targetEntity: "Memo",
        targetEntityId: memo2.id,
        description: "submitted memo " + memo2.referenceNumber,
        createdAt: new Date(auditNow - 3 * 86400000),
      },
      {
        organizationId: acme.id,
        eventType: "workflow.approved",
        actorUserId: bob.id,
        targetEntity: "Memo",
        targetEntityId: memo3.id,
        description: "approved step 'Department Head' on " + memo3.referenceNumber,
        createdAt: new Date(auditNow - 8 * 86400000),
      },
      {
        organizationId: acme.id,
        eventType: "workflow.rejected",
        actorUserId: carol.id,
        targetEntity: "Memo",
        targetEntityId: memo6.id,
        description: "rejected " + memo6.referenceNumber,
        createdAt: new Date(auditNow - 15 * 86400000),
      },
      {
        organizationId: acme.id,
        eventType: "workflow.change_requested",
        actorUserId: david.id,
        targetEntity: "Memo",
        targetEntityId: memo7.id,
        description: "requested changes on " + memo7.referenceNumber,
        createdAt: new Date(auditNow - 5 * 86400000),
      },
      {
        organizationId: acme.id,
        eventType: "workflow.completed",
        actorUserId: eva.id,
        targetEntity: "Memo",
        targetEntityId: memo5.id,
        description: "approved " + memo5.referenceNumber + " — workflow complete",
        createdAt: new Date(auditNow - 28 * 86400000),
      },
    ],
  });

  // -------------------------------------------------------------------------
  // Organization 2 — GlobalTech (for cross-tenant isolation testing)
  // -------------------------------------------------------------------------
  console.log("Seeding GlobalTech Industries…");

  const globaltech = await prisma.organization.create({
    data: {
      name: "GlobalTech Industries",
      slug: "globaltech",
      contactInfo: "Tech Park, Banani, Dhaka 1213, Bangladesh",
    },
  });

  const gtDepts: Record<string, string> = {};
  for (const [name, desc] of [
    ["Engineering", "Software and hardware engineering"],
    ["Marketing", "Product marketing"],
  ] as const) {
    const dept = await prisma.department.create({
      data: { organizationId: globaltech.id, name, description: desc },
    });
    gtDepts[name] = dept.id;
  }

  const gtUsers = await Promise.all(
    (
      [
        ["Sam Morgan", "admin@globaltech.com", ADMIN_PASSWORD, "ORG_ADMIN", "Engineering", "CTO"],
        ["Nina Hoque", "nina@globaltech.com", ORG_PASSWORD, "USER", "Marketing", "Marketing Lead"],
        ["Omar Faruk", "omar@globaltech.com", ORG_PASSWORD, "USER", "Engineering", "DevOps Engineer"],
      ] as const
    ).map(async ([name, email, pw, role, dept, designation]) => ({
      name,
      email,
      role,
      designation,
      departmentId: gtDepts[dept],
      passwordHash: await hash(pw),
    }))
  );

  const gtRow: Record<string, string> = {};
  for (const u of gtUsers) {
    const c = await prisma.user.create({
      data: {
        organizationId: globaltech.id,
        name: u.name,
        email: u.email,
        passwordHash: u.passwordHash,
        role: u.role as "ORG_ADMIN" | "USER",
        designation: u.designation,
        departmentId: u.departmentId,
      },
    });
    gtRow[u.email] = c.id;
  }

  await prisma.memoCategory.create({
    data: { organizationId: globaltech.id, name: "General", description: "General memos" },
  });

  const gtDraft = await prisma.memo.create({
    data: {
      organizationId: globaltech.id,
      referenceNumber: `GLOB-${year}-000001`,
      subject: "Draft: Intern Hiring Plan 2026",
      body: "Working draft for the intern hiring plan. Numbers to be finalized.",
      authorId: gtRow["nina@globaltech.com"],
      departmentId: gtDepts["Marketing"],
      priority: "NORMAL",
      status: "DRAFT",
    },
  });
  void gtDraft;

  console.log("Seed complete.");
  console.log("-----------------------------");
  console.log("Acme (acme):");
  console.log("  admin@acme.com  / Admin@123   — Org Admin");
  console.log("  arif@acme.com   / Member@123  — Author at Engineering");
  console.log("  bob@acme.com    / Member@123  — Department Head step");
  console.log("  carol@acme.com  / Member@123  — Finance step");
  console.log("  david@acme.com  / Member@123  — Director step");
  console.log("  eva@acme.com    / Member@123  — CEO step");
  console.log("GlobalTech (globaltech):");
  console.log("  admin@globaltech.com / Admin@123 — Org Admin");
  console.log("  nina@globaltech.com  / Member@123");
  console.log("  omar@globaltech.com  / Member@123");
  void standardTemplate;
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });