import { DAY, LENGTH_OPTIONS, START_OPTIONS, formatClock, formatLength } from "./timePicker";

// The options plus the current value, when it is not one of them (a shift saved
// at 5:45 or 7h 10m must still show, and keep, its real time).
function withCurrent(options, value) {
  return options.includes(value) ? options : [...options, value].sort((a, b) => a - b);
}

// Start and end pickers shared by the shift hours step and the event step.
// Length is the source of truth; the end time is derived from it.
export default function TimeFields({ idPrefix, startLabel, endLabel, startMin, length, onStart, onLength, disabled }) {
  return (
    <>
      <div className="day-add-field">
        <label htmlFor={`${idPrefix}-start`} className="shift-label">
          {startLabel}
        </label>
        <select
          id={`${idPrefix}-start`}
          className="shift-input"
          value={startMin}
          onChange={(e) => onStart(Number(e.target.value))}
          disabled={disabled}
        >
          {withCurrent(START_OPTIONS, startMin).map((m) => (
            <option key={m} value={m}>
              {formatClock(m)}
            </option>
          ))}
        </select>
      </div>
      <div className="day-add-field">
        <label htmlFor={`${idPrefix}-end`} className="shift-label">
          {endLabel} <span className="day-add-length">{formatLength(length)}</span>
        </label>
        <select
          id={`${idPrefix}-end`}
          className="shift-input"
          value={length}
          onChange={(e) => onLength(Number(e.target.value))}
          disabled={disabled}
        >
          {withCurrent(LENGTH_OPTIONS, length).map((len) => (
            <option key={len} value={len}>
              {formatClock(startMin + len)}
              {startMin + len >= DAY ? " (+1 day)" : ""}
            </option>
          ))}
        </select>
      </div>
    </>
  );
}
