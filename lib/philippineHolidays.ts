/**
 * Philippine Official Public Holidays
 * Source: Republic Act 9849, Proclamation No. 368 (2024–2026)
 * Each year is generated dynamically for Moveable Feasts.
 */

export interface PHHoliday {
  date: Date;
  name: string;
  type: 'regular' | 'special';
}

function d(year: number, month: number, day: number) {
  return new Date(year, month - 1, day);
}

/** Easter Sunday – Computus algorithm */
function easterSunday(year: number): Date {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d2 = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d2 - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day2 = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(year, month - 1, day2);
}

export function getPhilippineHolidays(year: number): PHHoliday[] {
  const easter = easterSunday(year);
  const maundyThursday = new Date(easter); maundyThursday.setDate(easter.getDate() - 3);
  const goodFriday = new Date(easter); goodFriday.setDate(easter.getDate() - 2);
  const blackSaturday = new Date(easter); blackSaturday.setDate(easter.getDate() - 1);

  const regular: PHHoliday[] = [
    { date: d(year, 1, 1),   name: "New Year's Day",                    type: 'regular' },
    { date: maundyThursday,  name: 'Maundy Thursday',                    type: 'regular' },
    { date: goodFriday,      name: 'Good Friday',                        type: 'regular' },
    { date: d(year, 4, 9),   name: 'Araw ng Kagitingan (Day of Valor)', type: 'regular' },
    { date: d(year, 5, 1),   name: 'Labor Day',                         type: 'regular' },
    { date: d(year, 6, 12),  name: 'Independence Day',                  type: 'regular' },
    { date: d(year, 8, 26),  name: 'National Heroes Day',               type: 'regular' },
    { date: d(year, 11, 30), name: 'Bonifacio Day',                     type: 'regular' },
    { date: d(year, 12, 25), name: 'Christmas Day',                     type: 'regular' },
    { date: d(year, 12, 30), name: 'Rizal Day',                         type: 'regular' },
  ];

  const special: PHHoliday[] = [
    { date: blackSaturday,   name: 'Black Saturday',                     type: 'special' },
    { date: d(year, 1, 28),  name: 'Chinese New Year (approx.)',         type: 'special' },
    { date: d(year, 8, 21),  name: 'Ninoy Aquino Day',                  type: 'special' },
    { date: d(year, 11, 1),  name: "All Saints' Day",                   type: 'special' },
    { date: d(year, 11, 2),  name: "All Souls' Day",                    type: 'special' },
    { date: d(year, 12, 8),  name: 'Feast of the Immaculate Conception',type: 'special' },
    { date: d(year, 12, 24), name: 'Christmas Eve',                      type: 'special' },
    { date: d(year, 12, 31), name: "New Year's Eve",                     type: 'special' },
  ];

  return [...regular, ...special];
}

/** Check if a date is a Philippine public holiday */
export function isPhHoliday(date: Date): PHHoliday | null {
  const year = date.getFullYear();
  const holidays = getPhilippineHolidays(year);
  return holidays.find(h =>
    h.date.getDate() === date.getDate() &&
    h.date.getMonth() === date.getMonth() &&
    h.date.getFullYear() === date.getFullYear()
  ) || null;
}

/** Check if a date is a weekend (Saturday or Sunday) */
export function isWeekend(date: Date): boolean {
  const day = date.getDay();
  return day === 0 || day === 6;
}

/** Check if time string (HH:mm) is after 5 PM */
export function isAfterHours(time: string): boolean {
  if (!time) return false;
  const [h] = time.split(':').map(Number);
  return h >= 17; // 5:00 PM
}
