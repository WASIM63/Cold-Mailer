import nodemailer from 'nodemailer';

/**
 * Send a single email with optional attachment.
 * @param {Object} opts
 * @param {string} opts.smtpUser
 * @param {string} opts.smtpPass
 * @param {string} opts.senderName
 * @param {string} opts.to
 * @param {string} opts.subject
 * @param {string} opts.body  - plain text body
 * @param {Buffer|null} opts.resumeBuffer
 * @param {string|null} opts.resumeFileName
 */
export async function sendEmail({ smtpUser, smtpPass, senderName, to, subject, body, resumeBuffer, resumeFileName }) {
  const transporter = nodemailer.createTransport({
    host: 'smtp.gmail.com',
    port: 587,
    secure: false,
    auth: { user: smtpUser, pass: smtpPass },
    connectionTimeout: 15000,
    greetingTimeout: 10000,
  });

  const mailOptions = {
    from: `"${senderName}" <${smtpUser}>`,
    to,
    subject,
    text: body,
    attachments: resumeBuffer
      ? [{ filename: resumeFileName || 'Resume.pdf', content: resumeBuffer }]
      : [],
  };

  await transporter.sendMail(mailOptions);
}

/**
 * Replace {{placeholder}} tokens with values from a data object.
 * Returns null if any placeholder has no matching key in data.
 */
export function renderTemplate(template, data) {
  const missing = [];
  const rendered = template.replace(/\{\{(\w+)\}\}/g, (_, key) => {
    if (key in data) return data[key];
    missing.push(key);
    return `{{${key}}}`;
  });
  return { rendered, missing };
}

/**
 * Extract all {{placeholder}} keys from a template string.
 */
export function extractPlaceholders(template) {
  const matches = template.matchAll(/\{\{(\w+)\}\}/g);
  return [...new Set([...matches].map((m) => m[1]))];
}
