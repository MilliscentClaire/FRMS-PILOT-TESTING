/**
 * Shared Personnel Services catalog & Protected Core + Custom Services logic.
 * Used by server/features/collaboration.js, EquipmentManagement.tsx, Step4PersonnelServices.tsx, and Step5ReviewSubmit.tsx.
 */

export const DEFAULT_PERSONNEL_SERVICES = [
  { role: 'janitorial', label: 'Janitorial', isProtected: true },
  { role: 'security', label: 'Security', isProtected: true },
  { role: 'electrician', label: 'Electrician', isProtected: true },
  { role: 'sound_operator', label: 'Sound Operator', isProtected: true },
  { role: 'generator_operator', label: 'Generator Operator', isProtected: true },
  { role: 'ict_technician', label: 'ICT Technician', isProtected: true },
  { role: 'technical', label: 'Technical Services', isProtected: false },
  { role: 'operator', label: 'Operator', isProtected: false },
];

export const CORE_PROTECTED_PERSONNEL_ROLES = new Set(
  DEFAULT_PERSONNEL_SERVICES.filter((s) => s.isProtected).map((s) => s.role)
);

const DEFAULT_ROLE_SET = new Set(DEFAULT_PERSONNEL_SERVICES.map((s) => s.role));
const DEFAULT_LABEL_BY_ROLE = new Map(
  DEFAULT_PERSONNEL_SERVICES.map((s) => [s.role, s.label])
);

export function isCoreProtectedPersonnelRole(role) {
  return CORE_PROTECTED_PERSONNEL_ROLES.has(String(role || '').trim().toLowerCase());
}

/**
 * Convert a human-readable service name into a clean lowercase snake_case role key.
 */
export function slugifyPersonnelRole(name) {
  return String(name || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 64);
}

/**
 * Format a personnel role key into a readable display label.
 */
export function formatPersonnelRoleLabel(role, explicitLabel) {
  const cleanLabel = String(explicitLabel || '').trim();
  if (cleanLabel) return cleanLabel;
  const key = String(role || '').trim().toLowerCase();
  if (DEFAULT_LABEL_BY_ROLE.has(key)) {
    return DEFAULT_LABEL_BY_ROLE.get(key);
  }
  return key
    .split('_')
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

/**
 * Merge built-in personnel services with database StaffCapacity rows.
 * - Protected core roles are always active (cannot be archived).
 * - Non-protected built-in roles and custom roles respect `isArchived`.
 */
export function mergePersonnelServices(dbRows = [], options = {}) {
  const { includeArchived = false } = options;
  const rowsByRole = new Map();

  for (const row of Array.isArray(dbRows) ? dbRows : []) {
    if (!row?.role) continue;
    rowsByRole.set(String(row.role).trim().toLowerCase(), row);
  }

  const merged = [];

  // 1. Built-in services in canonical order
  for (const def of DEFAULT_PERSONNEL_SERVICES) {
    const dbRow = rowsByRole.get(def.role);
    const isProtected = def.isProtected;
    const isArchived = isProtected ? false : Boolean(dbRow?.isArchived);
    if (!includeArchived && isArchived) continue;

    merged.push({
      role: def.role,
      label: formatPersonnelRoleLabel(def.role, dbRow?.label || def.label),
      available: Number(dbRow?.available ?? 0),
      note: dbRow?.note || '',
      isProtected,
      isCustom: false,
      isArchived,
    });
  }

  // 2. Custom services added by GBMO / Admin
  for (const [roleKey, dbRow] of rowsByRole.entries()) {
    if (DEFAULT_ROLE_SET.has(roleKey)) continue;
    const isArchived = Boolean(dbRow?.isArchived);
    if (!includeArchived && isArchived) continue;

    merged.push({
      role: roleKey,
      label: formatPersonnelRoleLabel(roleKey, dbRow?.label),
      available: Number(dbRow?.available ?? 0),
      note: dbRow?.note || '',
      isProtected: false,
      isCustom: true,
      isArchived,
    });
  }

  return merged;
}
