export interface EmailTemplateContent {
  subject: string;
  text: string;
  html: string;
}

export function buildAccountCreatedEmail(params: {
  name?: string | null;
  email?: string | null;
  temporaryPassword?: string | null;
  createdBy?: string | null;
  organization?: string | null;
  department?: string | null;
}): EmailTemplateContent;

export function buildAccountVerifiedEmail(params: {
  name?: string | null;
  email?: string | null;
  verifiedBy?: string | null;
}): EmailTemplateContent;
