import { initDB, getConfig, getSentEmails, logEmail, sanitizeDbError } from '@/lib/db';
import { verifyAuth } from '@/lib/auth';
import { sendEmail, renderTemplate, extractPlaceholders } from '@/lib/mailer';
import { randomUUID } from 'crypto';

export const maxDuration = 300; // 5 min max on Vercel Pro; free tier is 60s

/**
 * POST /api/send-emails
 * Headers: Authorization: Bearer <token>
 * Body (multipart form):
 *   - companies: JSON string of company array
 *   - template: email body template string
 *   - subjectTemplate: email subject template
 *   - resume: File (PDF)
 *   - allowResend: 'true' | 'false'
 */
export async function POST(req) {
  const encoder = new TextEncoder();

  // Verify authentication before opening stream
  const { user, error: authError } = await verifyAuth(req);
  if (authError || !user) {
    return new Response(
      encoder.encode(`data: ${JSON.stringify({ type: 'error', message: authError || 'Unauthorized: Please sign in.' })}\n\n`),
      {
        status: 401,
        headers: {
          'Content-Type': 'text/event-stream',
          'Cache-Control': 'no-cache',
        },
      }
    );
  }

  const userId = user.id;

  const stream = new ReadableStream({
    async start(controller) {
      function send(data) {
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(data)}\n\n`));
      }

      try {
        await initDB();

        const formData = await req.formData();
        const companiesRaw = formData.get('companies');
        const template = formData.get('template');
        const subjectTemplate = formData.get('subjectTemplate');
        const resumeFile = formData.get('resume');
        const allowResend = formData.get('allowResend') === 'true';

        if (!companiesRaw || !template || !subjectTemplate) {
          send({ type: 'error', message: 'Missing required fields: companies, template, subjectTemplate' });
          controller.close();
          return;
        }

        let companies;
        try {
          companies = JSON.parse(companiesRaw);
        } catch {
          send({ type: 'error', message: 'Invalid companies JSON' });
          controller.close();
          return;
        }

        // Load config from DB scoped to this user
        const smtpUser = await getConfig(userId, 'smtpUser');
        const smtpPass = await getConfig(userId, 'smtpPass');
        const senderName = (await getConfig(userId, 'senderName')) || 'Cold Mailer';
        const delayMs = parseInt((await getConfig(userId, 'delayMs')) || '5000', 10);
        const dailyLimit = parseInt((await getConfig(userId, 'dailyLimit')) || '40', 10);

        if (!smtpUser || !smtpPass) {
          send({ type: 'error', message: 'SMTP credentials not configured for your account. Go to Settings tab to enter your email and App Password.' });
          controller.close();
          return;
        }

        // Validate placeholders vs first company row
        const templatePlaceholders = [
          ...extractPlaceholders(template),
          ...extractPlaceholders(subjectTemplate),
        ];
        const uniquePlaceholders = [...new Set(templatePlaceholders)];
        const sampleCompany = companies[0] || {};
        const companyFields = Object.keys(sampleCompany);

        const missingPlaceholders = uniquePlaceholders.filter(
          (p) => !companyFields.includes(p)
        );

        if (missingPlaceholders.length > 0) {
          send({
            type: 'error',
            message: `Template placeholders not found in company data: {{${missingPlaceholders.join('}}, {{')}}}. Available fields: ${companyFields.join(', ')}`,
          });
          controller.close();
          return;
        }

        // Load resume if provided
        let resumeBuffer = null;
        let resumeFileName = null;
        if (resumeFile && resumeFile.size > 0) {
          resumeBuffer = Buffer.from(await resumeFile.arrayBuffer());
          resumeFileName = resumeFile.name;
        }

        // Get already-sent emails scoped to this user
        const sentEmails = allowResend ? new Set() : await getSentEmails(userId);
        const sessionId = randomUUID();

        send({ type: 'start', total: companies.length, sessionId });

        let sentCount = 0;
        let failedCount = 0;
        let skippedCount = 0;
        let processedToday = 0;

        for (let i = 0; i < companies.length; i++) {
          const company = companies[i];

          if (processedToday >= dailyLimit) {
            send({
              type: 'limit_reached',
              message: `Daily limit of ${dailyLimit} reached for your account. Stopping.`,
              sentCount,
              failedCount,
              skippedCount,
            });
            break;
          }

          const hrEmail = company.hr_email;
          const companyName = company.company_name;

          if (!hrEmail) {
            send({ type: 'skip', index: i, company: companyName, reason: 'No hr_email' });
            skippedCount++;
            continue;
          }

          // Skip if already sent by this user
          if (sentEmails.has(hrEmail)) {
            send({ type: 'skip', index: i, company: companyName, email: hrEmail, reason: 'Already sent' });
            skippedCount++;
            await logEmail({ userId, hrEmail, companyName, status: 'skipped', sessionId });
            continue;
          }

          // Render templates
          const { rendered: bodyRendered, missing: bodyMissing } = renderTemplate(template, company);
          const { rendered: subjectRendered, missing: subjectMissing } = renderTemplate(subjectTemplate, company);

          if (bodyMissing.length > 0 || subjectMissing.length > 0) {
            const allMissing = [...bodyMissing, ...subjectMissing];
            send({
              type: 'skip',
              index: i,
              company: companyName,
              email: hrEmail,
              reason: `Missing placeholders: ${allMissing.join(', ')}`,
            });
            skippedCount++;
            continue;
          }

          try {
            await sendEmail({
              smtpUser,
              smtpPass,
              senderName,
              to: hrEmail,
              subject: subjectRendered,
              body: bodyRendered,
              resumeBuffer,
              resumeFileName,
            });

            sentCount++;
            processedToday++;
            await logEmail({ userId, hrEmail, companyName, status: 'sent', sessionId });
            send({
              type: 'sent',
              index: i,
              company: companyName,
              email: hrEmail,
              sentCount,
              failedCount,
              skippedCount,
            });
          } catch (err) {
            failedCount++;
            processedToday++;
            await logEmail({ userId, hrEmail, companyName, status: 'failed', errorMsg: err.message, sessionId });
            send({
              type: 'failed',
              index: i,
              company: companyName,
              email: hrEmail,
              error: err.message,
              sentCount,
              failedCount,
              skippedCount,
            });
          }

          // Delay between sends
          if (i < companies.length - 1) {
            await new Promise((r) => setTimeout(r, delayMs));
          }
        }

        send({
          type: 'done',
          sentCount,
          failedCount,
          skippedCount,
          total: companies.length,
        });
      } catch (err) {
        controller.enqueue(
          encoder.encode(`data: ${JSON.stringify({ type: 'error', message: sanitizeDbError(err) })}\n\n`)
        );
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
    },
  });
}
