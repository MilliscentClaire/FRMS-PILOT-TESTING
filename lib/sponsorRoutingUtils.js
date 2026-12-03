// Shared sponsoring-entity department routing helper (ESM, usable by both server/index.js and frontend/api TS)
// Determines which department (if any) owns the `initial-faculty` (Dean / Department Head) stage:
//   1. Accredited org under "Office of Student Affairs" (university-wide) -> skip Dean stage entirely (no college Dean).
//   2. Accredited org under a specific college (e.g. SBA, CEA, SCIS)     -> route Dean stage to THAT college, not user.department.
//   3. Explicit requestingOrg matching a college/department               -> route Dean stage to THAT college, not user.department.
//   4. Otherwise (no explicit sponsor / "none" / "Others")                -> fall back to requester's user.department.

import { ACCREDITED_ORGANIZATIONS_DATA, OSA_ADVISER_FALLBACK } from './accreditedOrgsData.js';

export function normalizeDepartmentKey(dept) {
  if (!dept) return '';
  const raw = String(dept).trim().toLowerCase();
  if (!raw || raw === 'unassigned' || raw === 'n/a' || raw === 'others' || raw === 'none') return '';

  if (
    raw.includes('computer') ||
    raw.includes('information sciences') ||
    raw.includes('information technology') ||
    raw.includes('(scis)') ||
    raw === 'scis' ||
    raw === 'ccs'
  ) return 'scis';

  if (
    raw.includes('engineering') ||
    raw.includes('architecture') ||
    raw.includes('(cea)') ||
    raw === 'cea'
  ) return 'cea';

  if (
    raw.includes('business') ||
    raw.includes('accountancy') ||
    raw.includes('(sba)') ||
    raw === 'sba' ||
    raw === 'cba'
  ) return 'sba';

  if (
    raw.includes('arts and sciences') ||
    raw.includes('social and natural sciences') ||
    raw.includes('(ssns)') ||
    raw === 'ssns' ||
    raw === 'cas'
  ) return 'ssns';

  if (
    raw.includes('nursing') ||
    raw.includes('allied health') ||
    raw.includes('(snahs)') ||
    raw === 'snahs'
  ) return 'snahs';

  if (
    raw.includes('criminal justice') ||
    raw.includes('(ccje)') ||
    raw === 'ccje'
  ) return 'ccje';

  if (
    raw.includes('teacher education') ||
    raw.includes('college of education') ||
    raw.includes('(sted)') ||
    raw === 'sted' ||
    raw === 'education'
  ) return 'sted';

  if (raw.includes('school of law') || raw === 'law') return 'law';
  if (raw.includes('elementary')) return 'elementary';
  if (raw.includes('junior high')) return 'jhs';
  if (raw.includes('senior high')) return 'shs';

  if (
    raw.includes('student affairs') ||
    raw.includes('student council') ||
    raw.includes('student government') ||
    raw.includes('school publication') ||
    raw.includes('fraternity') ||
    raw.includes('sorority') ||
    raw.includes('non-academic') ||
    raw.includes('student organization') ||
    raw === 'academic organization' ||
    raw === 'osa' ||
    raw === 'sac'
  ) return 'osa';

  return raw;
}

const KNOWN_ACADEMIC_DEPT_KEYS = new Set([
  'scis',
  'cea',
  'sba',
  'ssns',
  'snahs',
  'ccje',
  'sted',
  'law',
  'elementary',
  'jhs',
  'shs',
]);

export function canManageOrgDirectory(user) {
  if (!user || user.isEndorsed) return false;
  const role = String(user.role || '').trim().toLowerCase();
  const sub = String(user.subtype || '').trim().toLowerCase();
  if (role === 'faculty' && sub === 'sac') return true;
  if (role === 'admin' && (sub === 'global_admin' || user.isSuperUser === true)) return true;
  return false;
}

export function mergeAccreditedDirectory(overrides = []) {
  const byKey = new Map();
  const orderedKeys = [];

  const upsert = (entry) => {
    if (!entry || !entry.name) return;
    const canonicalName = String(entry.name).trim();
    if (!canonicalName) return;
    const key = canonicalName.toLowerCase();
    const prev = byKey.get(key) || {};
    const adviserListed = entry.adviserListed !== undefined ? Boolean(entry.adviserListed) : Boolean(prev.adviserListed);
    const merged = {
      ...prev,
      ...entry,
      name: prev.name || canonicalName,
      category: String(entry.category || prev.category || 'Academic').trim(),
      department: String(entry.department || prev.department || 'Office of Student Affairs').trim(),
      presidentName: String(entry.presidentName ?? prev.presidentName ?? '').trim(),
      presidentEmail: String(entry.presidentEmail ?? prev.presidentEmail ?? '').trim(),
      presidentTitle: String(entry.presidentTitle || prev.presidentTitle || 'President').trim(),
      adviserListed,
      adviserName: adviserListed ? String(entry.adviserName ?? prev.adviserName ?? '').trim() : '',
      adviserEmail: adviserListed ? String(entry.adviserEmail ?? prev.adviserEmail ?? '').trim() : '',
    };
    if (!byKey.has(key)) {
      orderedKeys.push(key);
    }
    byKey.set(key, merged);
  };

  for (const baseOrg of ACCREDITED_ORGANIZATIONS_DATA) {
    upsert(baseOrg);
  }
  if (Array.isArray(overrides)) {
    for (const ov of overrides) {
      upsert(ov);
    }
  }

  return orderedKeys
    .map((k) => byKey.get(k))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function findAccreditedOrganization(orgName, directory = ACCREDITED_ORGANIZATIONS_DATA) {
  if (!orgName) return null;
  const needle = String(orgName).trim().toLowerCase();
  if (!needle || needle === 'none' || needle === 'others' || needle === 'external organization') {
    return null;
  }
  const source = Array.isArray(directory) ? directory : ACCREDITED_ORGANIZATIONS_DATA;
  return (
    source.find(
      (o) => String(o.name || '').trim().toLowerCase() === needle,
    ) || null
  );
}

/**
 * Resolve the sponsoring department and whether the Dean / Department Head (`initial-faculty`) stage applies.
 */
export function resolveSponsorRouting(requestingOrg, fallbackUserDepartment, directory = ACCREDITED_ORGANIZATIONS_DATA) {
  const rawOrg = String(requestingOrg || '').trim();
  const rawFallback = String(fallbackUserDepartment || '').trim();

  // 1. Check accredited university organizations directory first
  const matchedOrg = findAccreditedOrganization(rawOrg, directory);
  if (matchedOrg) {
    const orgDeptNorm = normalizeDepartmentKey(matchedOrg.department);
    if (!orgDeptNorm || orgDeptNorm === 'osa') {
      return {
        isUniversityWideOrg: true,
        shouldSkipDeanStage: true,
        targetDepartment: null,
        matchedOrg,
      };
    }
    return {
      isUniversityWideOrg: false,
      shouldSkipDeanStage: false,
      targetDepartment: matchedOrg.department,
      matchedOrg,
    };
  }

  // 2. Check if requestingOrg itself is an explicit department or university-wide OSA/SAC
  if (rawOrg) {
    const orgNorm = normalizeDepartmentKey(rawOrg);
    if (orgNorm === 'osa') {
      return {
        isUniversityWideOrg: true,
        shouldSkipDeanStage: true,
        targetDepartment: null,
        matchedOrg: null,
      };
    }
    if (KNOWN_ACADEMIC_DEPT_KEYS.has(orgNorm)) {
      return {
        isUniversityWideOrg: false,
        shouldSkipDeanStage: false,
        targetDepartment: rawOrg,
        matchedOrg: null,
      };
    }
  }

  // 3. Fallback to requester's personal department (when no specific org/department was chosen)
  const fallbackNorm = normalizeDepartmentKey(rawFallback);
  if (fallbackNorm === 'osa') {
    return {
      isUniversityWideOrg: true,
      shouldSkipDeanStage: true,
      targetDepartment: null,
      matchedOrg: null,
    };
  }
  if (fallbackNorm) {
    return {
      isUniversityWideOrg: false,
      shouldSkipDeanStage: false,
      targetDepartment: rawFallback,
      matchedOrg: null,
    };
  }

  // 4. Last resort: if requestingOrg is a custom non-empty string (e.g. unlisted org), return it
  return {
    isUniversityWideOrg: false,
    shouldSkipDeanStage: false,
    targetDepartment: rawOrg || null,
    matchedOrg: null,
  };
}

const DEMO_ORG_ADVISERS = {
  'association of computer studies students (acss)': {
    orgName: 'Association of Computer Studies Students (ACSS)',
    category: 'Academic',
    department: 'School of Computer and Information Sciences (SCIS)',
    adviserName: 'Ms. Luisa M. Bautista',
    adviserEmail: 'faculty.advisor@unc.edu.ph',
    adviserListed: true,
    isOsaFallback: false,
    presidentTitle: null,
    isAccredited: true,
  },
  'unc glee club': {
    orgName: 'UNC Glee Club',
    category: 'Non-Academic',
    department: 'Office of Student Affairs',
    adviserName: 'Prof. Elena Villanueva',
    adviserEmail: 'adviser.glee@unc.edu.ph',
    adviserListed: true,
    isOsaFallback: false,
    presidentTitle: null,
    isAccredited: true,
  },
};

const OFFICER_ROLE_SUFFIX_RE =
  /\s*\((?:president\s*\/\s*chairperson|president|vice president|vp|secretary|treasurer|auditor|editor-in-chief|chairperson|p\.?r\.?o\.?(?:\s*\/\s*authorized officer)?|officer|member|adviser|advisor|coordinator)\)\s*$/i;

export function stripOrgRoleSuffix(rawName) {
  let cleaned = String(rawName || '').trim();
  while (OFFICER_ROLE_SUFFIX_RE.test(cleaned)) {
    cleaned = cleaned.replace(OFFICER_ROLE_SUFFIX_RE, '').trim();
  }
  return cleaned;
}

export function parseUserOrganizationNames(rawOrganizations) {
  let items = [];
  if (Array.isArray(rawOrganizations)) {
    items = rawOrganizations;
  } else if (typeof rawOrganizations === 'string') {
    const trimmed = rawOrganizations.trim();
    if (trimmed) {
      if (trimmed.startsWith('[')) {
        try {
          const parsed = JSON.parse(trimmed);
          if (Array.isArray(parsed)) items = parsed;
        } catch {
          items = [trimmed];
        }
      } else {
        items = trimmed.split(/[;,]/);
      }
    }
  }

  const seen = new Set();
  const result = [];
  for (const item of items) {
    const cleaned = stripOrgRoleSuffix(item);
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(cleaned);
  }
  return result;
}

export function resolveOrganizationAdviser(orgName, directory = ACCREDITED_ORGANIZATIONS_DATA) {
  const cleaned = stripOrgRoleSuffix(orgName);
  if (!cleaned) return null;

  const matched = findAccreditedOrganization(cleaned, directory);
  if (matched) {
    const hasListed = Boolean(matched.adviserListed && matched.adviserName && matched.adviserEmail);
    return {
      orgName: matched.name,
      category: matched.category || 'Student Organization',
      department: matched.department || null,
      adviserName: hasListed ? matched.adviserName : OSA_ADVISER_FALLBACK.name,
      adviserEmail: hasListed ? matched.adviserEmail : OSA_ADVISER_FALLBACK.email,
      adviserListed: Boolean(matched.adviserListed),
      isOsaFallback: !hasListed,
      presidentTitle: matched.presidentTitle || null,
      isAccredited: true,
    };
  }

  const demoMatch = DEMO_ORG_ADVISERS[cleaned.toLowerCase()];
  if (demoMatch) {
    return { ...demoMatch };
  }

  return null;
}

export function getUserConnectedOrganizations(user, directory = ACCREDITED_ORGANIZATIONS_DATA) {
  if (!user) return [];
  const connected = [];
  const seen = new Set();
  const source = Array.isArray(directory) ? directory : ACCREDITED_ORGANIZATIONS_DATA;

  const pushOrg = (rawName, userDeptFallback = null) => {
    const cleaned = stripOrgRoleSuffix(rawName);
    if (!cleaned || cleaned.toLowerCase() === 'none') return;
    const resolved = resolveOrganizationAdviser(cleaned, source);
    const canonicalName = resolved ? resolved.orgName : cleaned;
    const key = canonicalName.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);

    if (resolved) {
      connected.push({
        name: resolved.orgName,
        category: resolved.category,
        department: resolved.department,
        adviserName: resolved.adviserName,
        adviserEmail: resolved.adviserEmail,
        adviserListed: resolved.adviserListed,
        isOsaFallback: resolved.isOsaFallback,
        presidentTitle: resolved.presidentTitle,
        isAccredited: resolved.isAccredited,
      });
    } else {
      connected.push({
        name: canonicalName,
        category: canonicalName.toLowerCase().includes('academic') ? 'Academic' : 'Student Organization',
        department: userDeptFallback || null,
        adviserName: OSA_ADVISER_FALLBACK.name,
        adviserEmail: OSA_ADVISER_FALLBACK.email,
        adviserListed: false,
        isOsaFallback: true,
        presidentTitle: null,
        isAccredited: false,
      });
    }
  };

  for (const name of parseUserOrganizationNames(user.organizations)) {
    pushOrg(name, user.department || null);
  }

  const email = String(user.email || '').trim().toLowerCase();
  if (email) {
    for (const org of source) {
      if (String(org.presidentEmail || '').trim().toLowerCase() === email) {
        pushOrg(org.name, org.department || user.department || null);
      }
    }
  }

  return connected;
}

export function isInstitutionalOrgAccount(connectedOrgs) {
  if (!Array.isArray(connectedOrgs) || connectedOrgs.length === 0) return false;
  return connectedOrgs.some((org) => {
    const cat = String(org?.category || '').trim().toLowerCase();
    return cat === 'student government & councils' || cat === 'school publication';
  });
}

export function canStudentRequestAsDepartment(user, connectedOrgs) {
  if (!Array.isArray(connectedOrgs) || connectedOrgs.length === 0) {
    return true;
  }
  if (isInstitutionalOrgAccount(connectedOrgs)) {
    return false;
  }
  const deptKey = normalizeDepartmentKey(user?.department);
  return Boolean(deptKey && KNOWN_ACADEMIC_DEPT_KEYS.has(deptKey));
}

export function resolveStudentBookingIdentity(user, requestedOrg, directory = ACCREDITED_ORGANIZATIONS_DATA) {
  const connectedOrgs = getUserConnectedOrganizations(user, directory);
  const allowDeptOption = canStudentRequestAsDepartment(user, connectedOrgs);
  const cleaned = stripOrgRoleSuffix(requestedOrg);
  const cleanedLower = cleaned.toLowerCase();
  const userDept = String(user?.department || '').trim();

  const matchedConnected = connectedOrgs.find((org) => org.name.toLowerCase() === cleanedLower);
  if (matchedConnected) {
    return {
      ok: true,
      mode: 'organization',
      requestingOrg: matchedConnected.name,
      adviserName: matchedConnected.adviserName,
      adviserEmail: matchedConnected.adviserEmail,
      isOsaFallback: matchedConnected.isOsaFallback,
      includeOrganizationAdviser: true,
      matchedConnectedOrg: matchedConnected,
    };
  }

  if (!allowDeptOption) {
    return {
      ok: false,
      error: 'This student organization account may only submit reservations under its linked organization.',
    };
  }

  if (!cleaned || cleanedLower === 'none') {
    return {
      ok: true,
      mode: 'department',
      requestingOrg: userDept,
      adviserName: null,
      adviserEmail: null,
      isOsaFallback: false,
      includeOrganizationAdviser: false,
      matchedConnectedOrg: null,
    };
  }

  const userDeptNorm = normalizeDepartmentKey(userDept);
  const reqNorm = normalizeDepartmentKey(cleaned);
  if (userDeptNorm && reqNorm && userDeptNorm === reqNorm) {
    return {
      ok: true,
      mode: 'department',
      requestingOrg: userDept || cleaned,
      adviserName: null,
      adviserEmail: null,
      isOsaFallback: false,
      includeOrganizationAdviser: false,
      matchedConnectedOrg: null,
    };
  }

  return {
    ok: false,
    error: 'Students may only file reservations as a linked student organization or under their own department.',
  };
}
