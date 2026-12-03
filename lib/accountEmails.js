// Email templates for account creation (temporary password) and account verification.

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Build welcome email with temporary password for accounts created by an Adviser / Dean / Admin.
 */
export function buildAccountCreatedEmail({
  name,
  email,
  temporaryPassword,
  createdBy,
  organization,
  department,
}) {
  const displayName = String(name || 'User').trim();
  const displayEmail = String(email || '').trim();
  const tempPw = String(temporaryPassword || '').trim();
  const creator = String(createdBy || 'your University Administrator / Adviser').trim();
  const scopeLine = organization
    ? `Organization: ${organization}`
    : department && department !== 'Unassigned'
      ? `Department: ${department}`
      : '';

  const subject = '[UNC F.R.M.S.] Your Account Credentials — Please Change Your Password';

  const text = [
    `Hello ${displayName},`,
    '',
    `An account has been created for you on the UNC Facility Reservation Management System (F.R.M.S.) by ${creator}.`,
    ...(scopeLine ? [scopeLine] : []),
    '',
    'Your Sign-In Credentials:',
    `  Email: ${displayEmail}`,
    `  Temporary Password: ${tempPw}`,
    '',
    'For your security, please sign in using this temporary password and immediately update it under Profile -> Change Password.',
    '',
    '--',
    'University of Nueva Caceres',
    'Facility Reservation Management System (F.R.M.S.)',
  ].join('\n');

  const html = `
    <div style="font-family: Arial, sans-serif; color: #1f2937; max-width: 560px; margin: 0 auto; line-height: 1.5;">
      <h2 style="color: #8B1522; margin-bottom: 8px;">Welcome to UNC F.R.M.S.</h2>
      <p>Hello <strong>${escapeHtml(displayName)}</strong>,</p>
      <p>An account has been created for you on the UNC Facility Reservation Management System by <strong>${escapeHtml(creator)}</strong>.</p>
      ${scopeLine ? `<p style="color: #4b5563;">${escapeHtml(scopeLine)}</p>` : ''}
      <div style="background: #f9fafb; border: 1px solid #e5e7eb; border-radius: 8px; padding: 14px 16px; margin: 16px 0;">
        <p style="margin: 4px 0;"><strong>Email:</strong> ${escapeHtml(displayEmail)}</p>
        <p style="margin: 4px 0;"><strong>Temporary Password:</strong> <code style="background: #fff; border: 1px solid #d1d5db; padding: 2px 6px; border-radius: 4px; font-size: 14px;">${escapeHtml(tempPw)}</code></p>
      </div>
      <p><strong>Security Reminder:</strong> Please sign in with this temporary password and immediately update it under <strong>Profile &rarr; Change Password</strong>.</p>
      <hr style="border: none; border-top: 1px solid #e5e7eb; margin: 20px 0;" />
      <p style="font-size: 12px; color: #6b7280;">University of Nueva Caceres — Facility Reservation Management System (F.R.M.S.)</p>
    </div>
  `.trim();

  return { subject, text, html };
}

/**
 * Build verification approval email for self-registered users (never includes/resets password).
 */
export function buildAccountVerifiedEmail({ name, email, verifiedBy }) {
  const displayName = String(name || 'User').trim();
  const displayEmail = String(email || '').trim();
  const verifier = String(verifiedBy || 'your University Administrator / Adviser').trim();

  const subject = '[UNC F.R.M.S.] Your Account Has Been Verified';

  const text = [
    `Hello ${displayName},`,
    '',
    `Your UNC Facility Reservation Management System (F.R.M.S.) account (${displayEmail}) has been verified and approved by ${verifier}.`,
    '',
    'You can now sign in using your registered email and the password you created when you signed up.',
    '',
    '--',
    'University of Nueva Caceres',
    'Facility Reservation Management System (F.R.M.S.)',
  ].join('\n');

  const html = `
    <div style="font-family: Arial, sans-serif; color: #1f2937; max-width: 560px; margin: 0 auto; line-height: 1.5;">
      <h2 style="color: #8B1522; margin-bottom: 8px;">Account Verified</h2>
      <p>Hello <strong>${escapeHtml(displayName)}</strong>,</p>
      <p>Your UNC Facility Reservation Management System account (<strong>${escapeHtml(displayEmail)}</strong>) has been verified and approved by <strong>${escapeHtml(verifier)}</strong>.</p>
      <p>You can now sign in using your registered email and the password you chose during Sign Up.</p>
      <hr style="border: none; border-top: 1px solid #e5e7eb; margin: 20px 0;" />
      <p style="font-size: 12px; color: #6b7280;">University of Nueva Caceres — Facility Reservation Management System (F.R.M.S.)</p>
    </div>
  `.trim();

  return { subject, text, html };
}
