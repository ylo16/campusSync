const { buildPlan, subtract } = require('../src/planner');

const NOW = '2026-11-30T08:00'; // Monday
const a = (id, due, hours, extra = {}) => ({ id, title: `Task ${id}`, due_date: due, priority: 'medium', estimated_hours: hours, completed: false, ...extra });
const allBlocks = (plan) => plan.days.flatMap((d) => d.blocks.map((b) => ({ date: d.date, ...b })));

describe('subtract', () => {
  test('removes busy ranges and keeps free pieces', () => {
    expect(subtract(480, 1320, [[600, 675], [960, 1080]])).toEqual([[480, 600], [675, 960], [1080, 1320]]);
  });
});

describe('buildPlan', () => {
  test('never places study blocks on top of classes, practices, or shifts', () => {
    const busy = { '2026-11-30': [[600, 675], [960, 1080]] };
    const plan = buildPlan({ now: NOW, busy, assignments: [a(1, '2026-12-02T12:00', 6)] });
    for (const block of plan.days[0].blocks) {
      const s = Number(block.start.slice(0, 2)) * 60 + Number(block.start.slice(3));
      const e = Number(block.end.slice(0, 2)) * 60 + Number(block.end.slice(3));
      for (const [bs, be] of busy['2026-11-30']) expect(e <= bs || s >= be).toBe(true);
    }
    expect(plan.crunch.level).not.toBe('over');
  });

  test('schedules all the estimated time before the deadline', () => {
    const plan = buildPlan({ now: NOW, assignments: [a(1, '2026-12-03T17:00', 5)] });
    const minutes = allBlocks(plan).reduce((sum, b) => sum + (Number(b.end.slice(0, 2)) * 60 + Number(b.end.slice(3)) - Number(b.start.slice(0, 2)) * 60 - Number(b.start.slice(3))), 0);
    expect(minutes).toBe(300);
    expect(allBlocks(plan).every((b) => b.date <= '2026-12-03')).toBe(true);
  });

  test('nearer deadlines are scheduled first, and blocks are at most 2 hours', () => {
    const plan = buildPlan({ now: NOW, assignments: [a(1, '2026-12-04T12:00', 3), a(2, '2026-12-01T12:00', 3)] });
    expect(allBlocks(plan)[0].assignment_id).toBe(2);
    for (const b of allBlocks(plan)) {
      const len = (Number(b.end.slice(0, 2)) * 60 + Number(b.end.slice(3))) - (Number(b.start.slice(0, 2)) * 60 + Number(b.start.slice(3)));
      expect(len).toBeLessThanOrEqual(120);
    }
  });

  test('skips completed work and nothing is planned in the past', () => {
    const plan = buildPlan({ now: '2026-11-30T15:10', assignments: [a(1, '2026-12-02T12:00', 2, { completed: true }), a(2, '2026-12-02T12:00', 1)] });
    const blocks = allBlocks(plan);
    expect(blocks.every((b) => b.assignment_id === 2)).toBe(true);
    expect(blocks[0].start >= '15:30').toBe(true);
  });

  test('flags a crunch week when there is not enough free time', () => {
    // 40 hours of work due tomorrow with one free day
    const plan = buildPlan({ now: NOW, assignments: [a(1, '2026-12-01T12:00', 40, { title: 'Giant project' })] });
    expect(plan.crunch.level).toBe('over');
    expect(plan.crunch.shortfall[0].title).toBe('Giant project');
    expect(plan.crunch.shortfall[0].missing_hours).toBeGreaterThan(0);
  });

  test('flags a heavy week before it becomes impossible', () => {
    const plan = buildPlan({ now: NOW, assignments: [a(1, '2026-12-06T12:00', 20), a(2, '2026-12-06T12:00', 20)] });
    expect(['heavy', 'over']).toContain(plan.crunch.level);
  });

  test('a light week has no warning', () => {
    const plan = buildPlan({ now: NOW, assignments: [a(1, '2026-12-04T12:00', 2)] });
    expect(plan.crunch.level).toBe('ok');
    expect(plan.crunch.shortfall).toEqual([]);
  });

  test('uses 2 hours when no estimate was entered', () => {
    const plan = buildPlan({ now: NOW, assignments: [a(1, '2026-12-03T12:00', null)] });
    expect(plan.crunch.needed_hours).toBe(2);
  });
});
