const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

// Row of checkboxes for choosing meeting days; value is an array like ['Mon', 'Wed'].
export default function DayPicker({ value, onChange }) {
  function toggle(day) {
    onChange(value.includes(day) ? value.filter((d) => d !== day) : [...value, day]);
  }
  return (
    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
      {DAYS.map((day) => (
        <label key={day} style={{ display: 'flex', gap: 4, alignItems: 'center', color: 'inherit' }}>
          <input type="checkbox" checked={value.includes(day)} onChange={() => toggle(day)} />
          {day}
        </label>
      ))}
    </div>
  );
}
