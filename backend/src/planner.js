// Weekly study planner: pure functions (no database) so they are easy to test.
// AI-assisted: the first draft of the slot-filling loop was generated with an AI tool;
// I rewrote the deadline ordering and added the crunch-week rules, then tested it.

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const PRIORITY_RANK = { high: 0, medium: 1, low: 2 };

const toMinutes = (hhmm) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
const toHHMM = (min) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;

function addDays(dateStr, n) {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
const weekdayName = (dateStr) => DAY_NAMES[new Date(`${dateStr}T00:00:00Z`).getUTCDay()];

// Removes the busy ranges from [from, to] and returns the free ranges left, in order.
function subtract(from, to, busy) {
  let free = [[from, to]];
  for (const [bs, be] of busy) {
    const next = [];
    for (const [fs, fe] of free) {
      if (be <= fs || bs >= fe) next.push([fs, fe]);
      else {
        if (bs > fs) next.push([fs, bs]);
        if (be < fe) next.push([be, fe]);
      }
    }
    free = next;
  }
  return free.filter(([s, e]) => e > s);
}

/**
 * options:
 *  now            'YYYY-MM-DDTHH:MM' (student's local time)
 *  busy           { 'YYYY-MM-DD': [[startMin, endMin], ...] } classes, practices, shifts
 *  assignments    [{ id, title, due_date 'YYYY-MM-DDTHH:MM', priority, kind, estimated_hours, completed }]
 *  days           how many days to plan (default 7)
 *  dayStart/dayEnd  study window in minutes (default 08:00-22:00)
 *  maxBlock       longest single study block in minutes (default 120)
 *  maxPerDay      most study minutes in one day (default 360)
 */
function buildPlan(options) {
  const {
    now, busy = {}, assignments = [], days = 7,
    dayStart = 8 * 60, dayEnd = 22 * 60, maxBlock = 120, maxPerDay = 360,
  } = options;
  const today = now.slice(0, 10);
  const nowMin = toMinutes(now.slice(11, 16));

  const plan = [];
  for (let i = 0; i < days; i += 1) {
    const date = addDays(today, i);
    const from = i === 0 ? Math.max(dayStart, Math.ceil(nowMin / 30) * 30) : dayStart;
    const free = subtract(from, dayEnd, busy[date] || []).filter(([s, e]) => e - s >= 30);
    plan.push({
      date, day: weekdayName(date), free, studied: 0, blocks: [],
      free_minutes: Math.min(free.reduce((sum, [s, e]) => sum + (e - s), 0), maxPerDay),
    });
  }
  const windowEnd = `${addDays(today, days)}T00:00`;

  // Nearest deadline first, then higher priority. Items due after the window wait their turn.
  const todo = assignments
    .filter((a) => !a.completed && a.due_date >= now && a.due_date < `${addDays(today, days + 7)}T00:00`)
    .sort((a, b) => a.due_date.localeCompare(b.due_date) || PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority]);

  const shortfall = [];
  let neededMinutes = 0;
  for (const a of todo) {
    const total = Math.round((a.estimated_hours ?? 2) * 60);
    const inWindow = a.due_date < windowEnd;
    if (inWindow) neededMinutes += total;
    let left = total;
    // Spread work over the days before the deadline instead of cramming it into today.
    const daysUntilDue = Math.max(1, plan.filter((d) => d.date <= a.due_date.slice(0, 10)).length);
    const dailyCap = Math.max(60, Math.ceil(total / daysUntilDue / 30) * 30);
    // If spreading cannot fit everything, a second pass lifts the cap so nothing is dropped needlessly.
    for (const pass of [dailyCap, Infinity]) {
    for (const day of plan) {
      if (left <= 0) break;
      if (day.date > a.due_date.slice(0, 10)) break;
      let today = 0;
      const dueMin = day.date === a.due_date.slice(0, 10) ? toMinutes(a.due_date.slice(11, 16)) : Infinity;
      for (const slot of day.free) {
        while (left > 0 && slot[1] - slot[0] >= 30 && day.studied < maxPerDay && today < pass) {
          const end = Math.min(slot[0] + Math.min(maxBlock, left, maxPerDay - day.studied, pass - today), dueMin, slot[1]);
          const length = end - slot[0];
          if (length < 30 && left > length) break;
          if (length <= 0) break;
          day.blocks.push({ start: toHHMM(slot[0]), end: toHHMM(end), assignment_id: a.id, title: a.title, kind: a.kind || 'assignment' });
          day.studied += length;
          today += length;
          left -= length;
          slot[0] = end;
        }
      }
    }
    }
    if (left > 0 && inWindow) shortfall.push({ id: a.id, title: a.title, missing_hours: Math.round((left / 60) * 10) / 10 });
  }

  const availableMinutes = plan.reduce((sum, d) => sum + d.free_minutes, 0);
  const neededHours = Math.round((neededMinutes / 60) * 10) / 10;
  const availableHours = Math.round((availableMinutes / 60) * 10) / 10;
  let level = 'ok';
  if (shortfall.length > 0) level = 'over';
  else if (availableMinutes > 0 && neededMinutes > availableMinutes * 0.8) level = 'heavy';
  else if (availableMinutes === 0 && neededMinutes > 0) level = 'over';

  return {
    days: plan.map((d) => ({
      date: d.date, day: d.day,
      blocks: d.blocks.sort((x, y) => x.start.localeCompare(y.start)),
      study_hours: Math.round((d.studied / 60) * 10) / 10,
    })),
    crunch: { level, needed_hours: neededHours, available_hours: availableHours, shortfall },
  };
}

module.exports = { buildPlan, subtract, toMinutes, toHHMM, addDays, weekdayName };
