// Modular SMS Notification Hook for F.R.M.S.-UNC Field Personnel
// Dispatches SMS alerts via configured provider webhook when SMS_WEBHOOK_URL is set,
// or records a simulated local log hook for offline/sandbox verification (Romelo Corre, Interview 10).

export function getSmsConfig() {
  const webhookUrl = (process.env.SMS_WEBHOOK_URL || '').trim();
  const apiKey = (process.env.SMS_API_KEY || '').trim();
  const senderId = (process.env.SMS_SENDER_ID || 'UNC-FRMS').trim();
  return {
    configured: Boolean(webhookUrl),
    webhookUrl: webhookUrl ? '[configured]' : null,
    senderId,
    mode: webhookUrl ? 'webhook' : 'simulated',
  };
}

export async function sendFieldStaffSms({ to, role, message }) {
  const cfg = getSmsConfig();
  const target = String(to || '').trim();
  const cleanMsg = String(message || '').trim();

  if (!cleanMsg) {
    return { sent: false, simulated: false, reason: 'empty_message' };
  }

  if (!cfg.configured) {
    console.info(`[SMS-HOOK] (simulated) role=${role || 'field_staff'} to=${target || 'unit_on_duty'}: ${cleanMsg}`);
    return { sent: false, simulated: true, reason: 'sms_webhook_not_configured', role, to: target };
  }

  try {
    const res = await fetch(process.env.SMS_WEBHOOK_URL.trim(), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(process.env.SMS_API_KEY ? { Authorization: `Bearer ${process.env.SMS_API_KEY.trim()}` } : {}),
      },
      body: JSON.stringify({
        sender: cfg.senderId,
        to: target,
        role: role || 'field_staff',
        message: cleanMsg,
      }),
    });
    if (!res.ok) {
      return { sent: false, simulated: false, reason: `http_${res.status}` };
    }
    return { sent: true, simulated: false };
  } catch (err) {
    console.error('[SMS-HOOK] Dispatch failed:', err?.message || err);
    return { sent: false, simulated: false, reason: err?.message || 'sms_dispatch_error' };
  }
}
