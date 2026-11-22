// Gmail / SMTP Notification Mailer for F.R.M.S.-UNC
// Automatically dispatches email notifications via Nodemailer when SMTP credentials
// (SMTP_USER + SMTP_PASS or GMAIL_USER + GMAIL_APP_PASSWORD) are set in .env.
// Falls back gracefully to logging when SMTP is not configured.

import nodemailer from 'nodemailer';

let cachedTransporter = null;
let cachedKey = '';

export function getSmtpConfig() {
  const user = (process.env.SMTP_USER || process.env.GMAIL_USER || '').trim();
  const pass = (process.env.SMTP_PASS || process.env.GMAIL_APP_PASSWORD || '').trim();
  const host = (process.env.SMTP_HOST || 'smtp.gmail.com').trim();
  const port = Number(process.env.SMTP_PORT || 587);
  const secure = process.env.SMTP_SECURE === 'true' || port === 465;
  const from = (process.env.SMTP_FROM || (user ? `UNC F.R.M.S. <${user}>` : '')).trim();
  // SAFE MODE (default ON): the database now holds real adviser / officer addresses from the OSA
  // directory, so during testing only the sender mailbox + MAIL_TEST_RECIPIENTS may receive email.
  // Set MAIL_SAFE_MODE=false in .env only when the system goes live.
  const safeMode = String(process.env.MAIL_SAFE_MODE ?? 'true').trim().toLowerCase() !== 'false';
  const allowedRecipients = [
    ...String(process.env.MAIL_TEST_RECIPIENTS || '').split(','),
    user,
  ]
    .map((s) => String(s || '').trim().toLowerCase())
    .filter(Boolean);
  return {
    configured: Boolean(user && pass),
    user,
    pass,
    host,
    port,
    secure,
    from,
    safeMode,
    allowedRecipients: [...new Set(allowedRecipients)],
  };
}

function getTransporter() {
  const cfg = getSmtpConfig();
  if (!cfg.configured) return null;
  const key = `${cfg.host}:${cfg.port}:${cfg.user}:${cfg.pass.slice(0, 4)}`;
  if (!cachedTransporter || cachedKey !== key) {
    cachedTransporter = nodemailer.createTransport({
      host: cfg.host,
      port: cfg.port,
      secure: cfg.secure,
      auth: { user: cfg.user, pass: cfg.pass },
    });
    cachedKey = key;
  }
  return cachedTransporter;
}

export async function sendEmail({ to, subject, text, html }) {
  const cfg = getSmtpConfig();
  if (!to || !String(to).includes('@')) {
    return { sent: false, reason: 'no_valid_recipient' };
  }
  if (!cfg.configured) {
    return { sent: false, reason: 'smtp_not_configured' };
  }
  if (cfg.safeMode && !cfg.allowedRecipients.includes(String(to).trim().toLowerCase())) {
    return { sent: false, reason: 'blocked_by_safe_mode' };
  }
  try {
    const transporter = getTransporter();
    const info = await transporter.sendMail({
      from: cfg.from,
      to,
      subject,
      text,
      html,
    });
    return { sent: true, messageId: info.messageId };
  } catch (error) {
    console.error('[MAILER] Failed to send Gmail notification:', error?.message || error);
    return { sent: false, reason: error?.message || 'send_failed' };
  }
}

/**
 * Wraps Prisma's notification.create with a non-blocking Gmail email dispatch so
 * EVERY in-app notification created anywhere in the backend automatically emails
 * the target user (when SMTP_USER / SMTP_PASS are configured).
 */
export function withNotificationMailer(prisma) {
  return prisma.$extends({
    query: {
      notification: {
        async create({ args, query }) {
          const created = await query(args);
          // Fire-and-forget email dispatch so notifications never block HTTP requests
          Promise.resolve()
            .then(async () => {
              const cfg = getSmtpConfig();
              if (!cfg.configured) return;
              const user = created?.userId
                ? await prisma.user.findUnique({
                    where: { id: created.userId },
                    select: { email: true, endorsedTargetEmail: true, name: true },
                  })
                : null;
              const recipient = user?.endorsedTargetEmail || user?.email;
              if (!recipient || recipient.endsWith('.tmp')) return;
              const subject = `[UNC F.R.M.S.] ${created.title || 'Reservation Update'}`;
              const text = `Hello ${user?.name || 'User'},\n\n${created.message || ''}\n\n--\nUniversity of Nueva Caceres\nFacility Reservation Management System (F.R.M.S.)`;
              await sendEmail({ to: recipient, subject, text });
            })
            .catch((err) => {
              console.error('[MAILER] Async notification hook error:', err?.message || err);
            });
          return created;
        },
      },
    },
  });
}
