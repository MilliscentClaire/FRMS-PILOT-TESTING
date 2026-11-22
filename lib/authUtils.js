export const DEMO_GUEST_ACCOUNTS = [
  {
    email: 'guest@example.com',
    name: 'Maria Clara Foundation',
    role: 'guest',
    department: 'External Organization',
    password: 'guest123',
  },
  {
    email: 'events@nagacity.gov.ph',
    name: 'LGU Naga Event Office',
    role: 'guest',
    department: 'External Organization',
    password: 'password123',
  },
];

export function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase();
}

export function normalizeRole(role) {
  const normalized = String(role || '').trim().toLowerCase();
  return normalized === 'administrator' ? 'admin' : normalized;
}

export function isDemoGuestEmail(email) {
  const target = normalizeEmail(email);
  return DEMO_GUEST_ACCOUNTS.some((acc) => acc.email === target);
}

/**
 * Ensures seeded demo guest accounts exist and are verified without overwriting
 * existing accounts or custom passwords.
 */
export async function ensureDemoGuestAccounts(prisma, bcrypt, targetEmail = null) {
  if (!prisma || !prisma.user) return [];

  const filterEmail = targetEmail ? normalizeEmail(targetEmail) : null;
  const targets = filterEmail
    ? DEMO_GUEST_ACCOUNTS.filter((acc) => acc.email === filterEmail)
    : DEMO_GUEST_ACCOUNTS;

  const ensured = [];

  for (const account of targets) {
    try {
      const existing = await prisma.user.findUnique({ where: { email: account.email } });
      if (!existing) {
        const passwordHash = await bcrypt.hash(account.password, 10);
        const created = await prisma.user.create({
          data: {
            email: account.email,
            name: account.name,
            role: account.role,
            department: account.department,
            passwordHash,
            isVerified: true,
          },
        });
        ensured.push(created);
      } else if (normalizeRole(existing.role) === 'guest' && existing.isVerified === false) {
        const updated = await prisma.user.update({
          where: { id: existing.id },
          data: { isVerified: true },
        });
        ensured.push(updated);
      }
    } catch (err) {
      // Ignore duplicate key races if concurrent startup/login requests create the same demo user.
      if (err?.code !== 'P2002') {
        throw err;
      }
    }
  }

  return ensured;
}

/**
 * Shared credential verification used by both Express (/api/login) and Vercel (/api/login).
 * Normalizes email/role case, ensures demo guest accounts when absent, and exempts
 * external guest accounts from internal admin-verification gates.
 */
export async function authenticatePasswordUser({
  prisma,
  bcrypt,
  email,
  password,
  role,
}) {
  const normalizedEmail = normalizeEmail(email);
  const normalizedRole = normalizeRole(role);

  if (!normalizedEmail || !password) {
    return { ok: false, status: 400, error: 'Email and password are required' };
  }

  let user = await prisma.user.findUnique({ where: { email: normalizedEmail } });

  if (!user && isDemoGuestEmail(normalizedEmail)) {
    await ensureDemoGuestAccounts(prisma, bcrypt, normalizedEmail);
    user = await prisma.user.findUnique({ where: { email: normalizedEmail } });
  }

  if (!user) {
    return { ok: false, status: 401, error: 'Invalid credentials' };
  }

  const validPassword = await bcrypt.compare(String(password), user.passwordHash);
  if (!validPassword) {
    return { ok: false, status: 401, error: 'Invalid credentials' };
  }

  const dbRole = normalizeRole(user.role);
  if (normalizedRole && dbRole !== normalizedRole) {
    return {
      ok: false,
      status: 401,
      error: `Incorrect role selected. This account is registered as "${user.role}". Please select the correct role.`,
    };
  }

  const userStatus = String(user.status || 'active').trim().toLowerCase();
  if (userStatus !== 'active') {
    return {
      ok: false,
      status: 403,
      error: `Account is currently ${userStatus.replace(/_/g, ' ')}. Only active users are allowed to perform transactions.`,
    };
  }

  if (!user.isVerified && dbRole !== 'guest') {
    return {
      ok: false,
      status: 403,
      error: 'Account pending Admin approval. Please contact the GBMO.',
    };
  }

  return { ok: true, status: 200, user };
}
