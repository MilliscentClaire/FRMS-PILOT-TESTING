export interface DemoGuestAccount {
  email: string;
  name: string;
  role: string;
  department: string;
  password: string;
}

export const DEMO_GUEST_ACCOUNTS: DemoGuestAccount[];

export function normalizeEmail(email?: string | null): string;
export function normalizeRole(role?: string | null): string;
export function isDemoGuestEmail(email?: string | null): boolean;

export function ensureDemoGuestAccounts(
  prisma: any,
  bcrypt: { hash: (data: string, rounds: number) => Promise<string> },
  targetEmail?: string | null,
): Promise<any[]>;

export function authenticatePasswordUser(params: {
  prisma: any;
  bcrypt: {
    compare: (data: string, encrypted: string) => Promise<boolean>;
    hash: (data: string, rounds: number) => Promise<string>;
  };
  email?: string | null;
  password?: string | null;
  role?: string | null;
}): Promise<{ ok: boolean; status: number; error?: string; user?: any }>;
