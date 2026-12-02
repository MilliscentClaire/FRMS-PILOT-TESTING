// Shared sponsoring-entity department routing helper (ESM, usable by both server/index.js and frontend/api TS)
// Determines which department (if any) owns the `initial-faculty` (Dean / Department Head) stage:
//   1. Accredited org under "Office of Student Affairs" (university-wide) -> skip Dean stage entirely (no college Dean).
//   2. Accredited org under a specific college (e.g. SBA, CEA, SCIS)     -> route Dean stage to THAT college, not user.department.
//   3. Explicit requestingOrg matching a college/department               -> route Dean stage to THAT college, not user.department.
//   4. Otherwise (no explicit sponsor / "none" / "Others")                -> fall back to requester's user.department.

import { ACCREDITED_ORGANIZATIONS_DATA } from './accreditedOrgsData.js';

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

export function findAccreditedOrganization(orgName) {
  if (!orgName) return null;
  const needle = String(orgName).trim().toLowerCase();
  if (!needle || needle === 'none' || needle === 'others' || needle === 'external organization') {
    return null;
  }
  return (
    ACCREDITED_ORGANIZATIONS_DATA.find(
      (o) => String(o.name || '').trim().toLowerCase() === needle,
    ) || null
  );
}

/**
 * Resolve the sponsoring department and whether the Dean / Department Head (`initial-faculty`) stage applies.
 */
export function resolveSponsorRouting(requestingOrg, fallbackUserDepartment) {
  const rawOrg = String(requestingOrg || '').trim();
  const rawFallback = String(fallbackUserDepartment || '').trim();

  // 1. Check accredited university organizations directory first
  const matchedOrg = findAccreditedOrganization(rawOrg);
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
