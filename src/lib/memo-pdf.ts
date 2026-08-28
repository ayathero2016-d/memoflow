type ExportMemo = {
  referenceNumber: string;
  subject: string;
  body: string;
  priority: string;
  status: string;
  createdAt: Date;
  submittedAt: Date | null;
  finalizedAt: Date | null;
  author: { name: string; designation: string | null };
  department: { name: string } | null;
  category: { name: string } | null;
  attachments: { fileName: string; fileUrl: string; uploadedAt: Date }[];
  workflowSteps: {
    orderIndex: number;
    positionLabel: string;
    status: string;
    actionAt: Date | null;
    comment: string | null;
    assignee: { name: string };
  }[];
  comments: { type: string; text: string; createdAt: Date; author: { name: string } }[];
};

type ExportOrganization = { name: string; slug: string; contactInfo: string | null };

const date = (value: Date | null) =>
  value ? new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" }).format(value) : "-";

// Base PDF fonts use a limited character set. Transliteration keeps export
// dependable without adding a large server-side rendering dependency.
function pdfText(value: string) {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[→]/g, "->")
    .replace(/[^\x20-\x7E]/g, "?")
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}

function wrap(text: string, width = 92) {
  const lines: string[] = [];
  for (const paragraph of text.split(/\r?\n/)) {
    const words = paragraph.trim().split(/\s+/).filter(Boolean);
    if (!words.length) {
      lines.push("");
      continue;
    }
    let line = "";
    for (const word of words) {
      const next = line ? `${line} ${word}` : word;
      if (next.length > width && line) {
        lines.push(line);
        line = word;
      } else {
        line = next;
      }
    }
    if (line) lines.push(line);
  }
  return lines;
}

function section(lines: string[], title: string, content: string[]) {
  lines.push("", title);
  lines.push(...content);
}

/** Build a portable, server-generated PDF without requiring a browser session. */
export function buildMemoPdf(organization: ExportOrganization, memo: ExportMemo): Buffer {
  const lines = [
    organization.name,
    `Organization: ${organization.slug}${organization.contactInfo ? ` | ${organization.contactInfo}` : ""}`,
    "INTER-OFFICE MEMO EXPORT",
    "",
    `Memo number: ${memo.referenceNumber}`,
    `Subject: ${memo.subject}`,
    `Author: ${memo.author.name}${memo.author.designation ? ` (${memo.author.designation})` : ""}`,
    `Department: ${memo.department?.name ?? "-"}`,
    `Category: ${memo.category?.name ?? "-"} | Priority: ${memo.priority}`,
    `Created: ${date(memo.createdAt)} | Submitted: ${date(memo.submittedAt)}`,
    `Final status: ${memo.status}${memo.finalizedAt ? ` | Finalized: ${date(memo.finalizedAt)}` : ""}`,
  ];

  section(lines, "MEMO BODY", wrap(memo.body));
  section(
    lines,
    "ATTACHMENTS",
    memo.attachments.length
      ? memo.attachments.flatMap((attachment) => wrap(`- ${attachment.fileName} (${attachment.fileUrl})`))
      : ["No attachments."],
  );
  section(
    lines,
    "WORKFLOW AND APPROVAL HISTORY",
    memo.workflowSteps.length
      ? memo.workflowSteps.flatMap((step) =>
          wrap(
            `${step.orderIndex + 1}. ${step.positionLabel} - ${step.assignee.name}: ${step.status}` +
              `${step.actionAt ? ` on ${date(step.actionAt)}` : ""}` +
              `${step.comment ? ` | ${step.comment}` : ""}`,
          ),
        )
      : ["This memo has not entered a workflow."],
  );
  section(
    lines,
    "COMMENTS",
    memo.comments.length
      ? memo.comments.flatMap((comment) =>
          wrap(`[${date(comment.createdAt)}] ${comment.author.name} (${comment.type}): ${comment.text}`),
        )
      : ["No comments."],
  );

  const perPage = 48;
  const pages = Array.from({ length: Math.max(1, Math.ceil(lines.length / perPage)) }, (_, index) =>
    lines.slice(index * perPage, (index + 1) * perPage),
  );
  const pageIds = pages.map((_, index) => 3 + index * 2);
  const contentIds = pages.map((_, index) => 4 + index * 2);
  const objects: string[] = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    `<< /Type /Pages /Count ${pages.length} /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] >>`,
  ];

  pages.forEach((page, index) => {
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents ${contentIds[index]} 0 R >>`);
    const body = [
      "BT",
      "/F1 10 Tf",
      "50 790 Td",
      ...page.flatMap((line, lineIndex) => [lineIndex ? "0 -15 Td" : "", `(${pdfText(line)}) Tj`]).filter(Boolean),
      "ET",
    ].join("\n");
    objects.push(`<< /Length ${Buffer.byteLength(body, "latin1")} >>\nstream\n${body}\nendstream`);
  });
  // Font object is placed last so dynamic page/content object IDs stay simple.
  objects.push("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
  const fontId = objects.length;
  objects[2] = objects[2].replace("/F1 3 0 R", `/F1 ${fontId} 0 R`);
  for (let index = 0; index < pages.length; index++) {
    objects[2 + index * 2] = objects[2 + index * 2].replace("/F1 3 0 R", `/F1 ${fontId} 0 R`);
  }

  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  objects.forEach((object, index) => {
    offsets.push(Buffer.byteLength(pdf, "latin1"));
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });
  const xref = Buffer.byteLength(pdf, "latin1");
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  pdf += offsets.slice(1).map((offset) => `${offset.toString().padStart(10, "0")} 00000 n \n`).join("");
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(pdf, "latin1");
}
