const { parseDays, parseTime, parseDateTime } = require('../src/validators');

describe('parseDays', () => {
  test('orders days by week and joins them', () => {
    expect(parseDays(['Wed', 'Mon'])).toBe('Mon,Wed');
  });
  test('rejects empty lists and unknown days', () => {
    expect(parseDays([])).toBeNull();
    expect(parseDays(['Funday'])).toBeNull();
  });
});

describe('parseTime', () => {
  test('accepts HH:MM and returns HH:MM:SS', () => {
    expect(parseTime('09:05')).toBe('09:05:00');
  });
  test('rejects impossible times', () => {
    expect(parseTime('24:00')).toBeNull();
    expect(parseTime('9:5')).toBeNull();
    expect(parseTime(930)).toBeNull();
  });
});

describe('parseDateTime', () => {
  test('accepts datetime-local format', () => {
    expect(parseDateTime('2026-12-02T23:59')).toBe('2026-12-02 23:59:00');
  });
  test('rejects impossible calendar dates', () => {
    expect(parseDateTime('2026-02-30T10:00')).toBeNull();
  });
  test('rejects garbage', () => {
    expect(parseDateTime('tomorrow')).toBeNull();
    expect(parseDateTime(null)).toBeNull();
  });
});
