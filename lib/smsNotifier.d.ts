export interface SmsConfig {
  configured: boolean;
  webhookUrl: string | null;
  senderId: string;
  mode: 'webhook' | 'simulated';
}

export interface SmsDispatchResult {
  sent: boolean;
  simulated: boolean;
  reason?: string;
  role?: string;
  to?: string;
}

export function getSmsConfig(): SmsConfig;

export function sendFieldStaffSms(params: {
  to?: string;
  role?: string;
  message: string;
}): Promise<SmsDispatchResult>;
