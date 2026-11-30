// Shared input parsing so every route validates days and times the same way.
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

// Accepts an array like ['Wed', 'Mon'] and returns 'Mon,Wed' (week order), or null if invalid.
function parseDays(days) {
  if (!Array.isArray(days) || days.length === 0) return null;
  if (!days.every((d) => DAYS.includes(d))) return null;
  return DAYS.filter((d) => days.includes(d)).join(',');
}

// 'HH:MM' or 'HH:MM:SS' in, 'HH:MM:SS' out, or null if invalid.
function parseTime(value) {
  if (typeof value !== 'string') return null;
  const match = /^([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?$/.exec(value);
  if (!match) return null;
  return `${match[1]}:${match[2]}:${match[3] || '00'}`;
}

// 'YYYY-MM-DDTHH:MM' (datetime-local) or 'YYYY-MM-DD HH:MM[:SS]' in, MySQL DATETIME string out.
function parseDateTime(value) {
  if (typeof value !== 'string') return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})[T ]([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?$/.exec(value);
  if (!match) return null;
  const [, y, mo, d, h, mi, sec] = match;
  const check = new Date(`${y}-${mo}-${d}T00:00:00Z`);
  if (Number.isNaN(check.getTime()) || check.getUTCDate() !== Number(d)) return null;
  return `${y}-${mo}-${d} ${h}:${mi}:${sec || '00'}`;
}

const toHHMM = (time) => (time ? String(time).slice(0, 5) : null);
const splitDays = (days) => (days ? days.split(',') : []);

module.exports = { DAYS, parseDays, parseTime, parseDateTime, toHHMM, splitDays };
