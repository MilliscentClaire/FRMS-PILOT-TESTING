// Shared human-friendly display formatters across CalendarView, ReservationDetailsModal,
// RequestDetailsDialog, FacultyApprovals, AdminApprovals, and Step5ReviewSubmit.

const ACTIVITY_TYPE_LABELS: Record<string, string> = {
  student: "Student Sponsored",
  university: "University Sponsored",
  university_sponsored: "University Sponsored",
  guest: "Guest / External Event",
  academic: "Academic",
  seminar_workshop: "Seminar / Workshop",
  sporting_event: "Sporting Event",
  training: "Training",
  others: "Others",
};

const ADVISER_STATUS_LABELS: Record<string, string> = {
  pending: "Pending Confirmation",
  confirmed: "Confirmed Attendance",
  declined: "Declined",
  endorsed: "Declined — Replacement Endorsed",
  overridden: "Reassigned by GBMO",
  deadline_missed: "Deadline Missed (GBMO Action Required)",
  gbmo_approved_no_adviser: "Cleared by GBMO Without Adviser",
  not_required: "Not Required",
};

const PERSONNEL_ROLE_LABELS: Record<string, string> = {
  janitorial: "Janitorial",
  security: "Security",
  ict_technician: "ICT Technician",
  electrician: "Electricians",
  operator: "Operators",
  sound_operator: "Sound System Operator",
  generator_operator: "Generator Set Operator",
  glee_club: "Glee Club",
  hs_majorettes: "H/S Majorettes",
  college_band: "College Band",
  cat_rotc_colors: "CAT/ROTC Colors",
  hs_dxmc: "H/S DXMC",
  college_majorettes: "College Majorettes",
  van_vpaas: "Van (to be approved by VPAAS)",
};

function toTitleCase(text: string): string {
  return text
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(" ");
}

export function formatActivityType(raw?: string | null): string {
  if (!raw) return "Student Sponsored";
  const trimmed = String(raw).trim();
  if (!trimmed) return "Student Sponsored";
  const key = trimmed.toLowerCase();
  if (ACTIVITY_TYPE_LABELS[key]) return ACTIVITY_TYPE_LABELS[key];
  return toTitleCase(trimmed.replace(/[_-]+/g, " "));
}

export function formatAdviserStatus(status?: string | null): string {
  if (!status) return "Pending Confirmation";
  const key = String(status).trim().toLowerCase();
  if (!key) return "Pending Confirmation";
  if (ADVISER_STATUS_LABELS[key]) return ADVISER_STATUS_LABELS[key];
  return toTitleCase(key.replace(/[_-]+/g, " "));
}

export function formatPersonnelRole(role?: string | null): string {
  if (!role) return "Personnel";
  const trimmed = String(role).trim();
  if (!trimmed) return "Personnel";
  const key = trimmed.toLowerCase();
  if (PERSONNEL_ROLE_LABELS[key]) return PERSONNEL_ROLE_LABELS[key];
  return toTitleCase(trimmed.replace(/[_-]+/g, " "));
}

export function formatTime12Hour(time?: string | null): string {
  if (!time) return "";
  const raw = String(time).trim();
  if (!raw) return "";
  if (/[ap]m$/i.test(raw)) return raw;
  const parts = raw.split(":");
  const hour = parseInt(parts[0] || "0", 10);
  const minute = parseInt(parts[1] || "0", 10);
  if (Number.isNaN(hour)) return raw;
  const mins = Number.isNaN(minute) ? 0 : minute;
  const minStr = String(mins).padStart(2, "0");
  const period = hour >= 12 ? "PM" : "AM";
  const hour12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${hour12}:${minStr} ${period}`;
}

const PASSWORD_LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz";
const PASSWORD_DIGITS = "23456789";

function randomIndex(max: number): number {
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    const buf = new Uint32Array(1);
    crypto.getRandomValues(buf);
    return buf[0] % max;
  }
  return Math.floor(Math.random() * max);
}

/**
 * Generate an unambiguous alphanumeric password (excluding 0/O/1/l/I)
 * with a guaranteed mix of letters and digits when length >= 4.
 */
export function generateSuggestedPassword(length = 6): string {
  const targetLength = Math.max(1, Math.floor(length));
  const pool = PASSWORD_LETTERS + PASSWORD_DIGITS;
  const chars: string[] = [];

  if (targetLength >= 4) {
    chars.push(
      PASSWORD_LETTERS[randomIndex(PASSWORD_LETTERS.length)],
      PASSWORD_LETTERS[randomIndex(PASSWORD_LETTERS.length)],
      PASSWORD_DIGITS[randomIndex(PASSWORD_DIGITS.length)],
      PASSWORD_DIGITS[randomIndex(PASSWORD_DIGITS.length)],
    );
  }

  while (chars.length < targetLength) {
    chars.push(pool[randomIndex(pool.length)]);
  }

  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomIndex(i + 1);
    const tmp = chars[i];
    chars[i] = chars[j];
    chars[j] = tmp;
  }

  return chars.join("");
}
