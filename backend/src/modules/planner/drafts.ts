import type { Response } from "express";
import PDFDocument from "pdfkit";
import { Document, Packer, Paragraph, HeadingLevel } from "docx";
import type { DraftInput, ResumeContent } from "./contracts.js";

export function writeResumePdf(content: ResumeContent, res: Response) {
  const document = new PDFDocument({
    size: "A4",
    margin: 50,
    info: { Title: content.label },
  });
  res.attachment("careerforge-resume.pdf").type("application/pdf");
  document.pipe(res);
  const color = content.template === "modern" ? "#5d3764" : "#26313d";
  document
    .fillColor(color)
    .font("Helvetica-Bold")
    .fontSize(24)
    .text(content.name);
  if (content.headline) document.fontSize(13).text(content.headline);
  if (content.contact)
    document
      .fillColor("#343039")
      .font("Helvetica")
      .fontSize(10)
      .text(content.contact);
  for (const item of content.sections) {
    document
      .moveDown(0.85)
      .fillColor(color)
      .font("Helvetica-Bold")
      .fontSize(12)
      .text(item.heading);
    document
      .moveDown(0.28)
      .fillColor("#242129")
      .font("Helvetica")
      .fontSize(10.5)
      .text(item.body || " ");
  }
  document.end();
}

export function resumeDocx(content: ResumeContent) {
  const children = [
    new Paragraph({ text: content.name, heading: HeadingLevel.TITLE }),
    ...(content.headline
      ? [
          new Paragraph({
            text: content.headline,
            style: "Subtitle",
          }),
        ]
      : []),
    ...(content.contact ? [new Paragraph(content.contact)] : []),
  ];
  for (const item of content.sections) {
    children.push(
      new Paragraph({ text: item.heading, heading: HeadingLevel.HEADING_1 }),
    );
    for (const line of item.body.split("\n"))
      children.push(new Paragraph(line));
  }
  const color = content.template === "modern" ? "5D3764" : "26313D";
  return Packer.toBuffer(
    new Document({
      title: content.label,
      styles: {
        default: {
          title: { run: { color, bold: true, size: 48 } },
          heading1: { run: { color, bold: true, size: 24 } },
        },
      },
      sections: [{ children }],
    }),
  );
}

export function communicationTemplate(input: DraftInput, name: string) {
  const company = input.company || "[Company]";
  const role = input.role || "[Role]";
  const opening = input.tone === "formal" ? "Dear" : "Hi";
  const recipient = input.recipient || "Hiring team";
  const signoff =
    input.tone === "friendly"
      ? "Thanks"
      : input.tone === "formal"
        ? "Sincerely"
        : "Best";
  const templates: Record<DraftInput["kind"], [string, string]> = {
    "cover-letter": [
      "Application for " + role,
      "I am applying for the " +
        role +
        " position at " +
        company +
        ". I would welcome the opportunity to discuss how my background aligns with the role.",
    ],
    "application-email": [
      "Application for " + role,
      "I would like to be considered for the " +
        role +
        " position at " +
        company +
        ". Please let me know what information would be useful for the next step.",
    ],
    "recruiter-message": [
      role + " at " + company,
      "I am interested in the " +
        role +
        " opportunity at " +
        company +
        ". Would you be open to sharing what the team is looking for?",
    ],
    "connection-request": [
      "Connection request",
      "I am exploring " +
        role +
        " opportunities and would be glad to connect and learn more about your work at " +
        company +
        ".",
    ],
    "referral-request": [
      "Referral inquiry for " + role,
      "I am exploring the " +
        role +
        " role at " +
        company +
        ". If you are comfortable with it, could we discuss whether a referral would be appropriate?",
    ],
    whatsapp: [
      role + " opportunity",
      "I wanted to ask whether the " +
        role +
        " opportunity at " +
        company +
        " is still open. I can share my resume if helpful.",
    ],
    "interview-follow-up": [
      "Following up on " + role,
      "I wanted to follow up on the " +
        role +
        " interview at " +
        company +
        ". I remain interested and would appreciate any update about the next steps.",
    ],
    "thank-you": [
      "Thank you for your time",
      "Thank you for meeting with me about the " +
        role +
        " position at " +
        company +
        ". I appreciated the opportunity to learn more about the team.",
    ],
    "salary-negotiation": [
      "Compensation discussion · " + role,
      "Thank you for discussing the " +
        role +
        " opportunity. Could we review the compensation package and whether there is flexibility in the terms?",
    ],
    "offer-acceptance": [
      "Acceptance · " + role,
      "Thank you for the offer for the " +
        role +
        " role at " +
        company +
        ". I am pleased to accept and would appreciate confirmation of the next steps.",
    ],
    "offer-rejection": [
      "Decision on " + role,
      "Thank you for offering me the " +
        role +
        " position. After consideration, I have decided to decline. I appreciate your time and consideration.",
    ],
    introduction: [
      "Professional introduction",
      "I am " +
        name +
        " and I am exploring " +
        role +
        " opportunities. I would welcome the chance to introduce myself and learn more about your work.",
    ],
  };
  const [subject, base] = templates[input.kind];
  const body =
    input.tone === "concise"
      ? base.split(/(?<=\.)\s+/)[0]
      : input.tone === "confident"
        ? base
            .replace(/would welcome/gi, "welcome")
            .replace(/would appreciate/gi, "appreciate")
        : base;
  return {
    subject: subject.slice(0, 150),
    body: [
      opening + " " + recipient + ",",
      body,
      input.details,
      signoff + ",\n" + name,
    ]
      .filter(Boolean)
      .join("\n\n")
      .slice(0, 4500),
  };
}

export function safeCsvCell(input: unknown) {
  let value = String(input ?? "");
  if (/^(?:[\t\r\n]|[\s\uFEFF]*[=+@-])/.test(value)) value = "'" + value;
  return '"' + value.replaceAll('"', '""') + '"';
}
