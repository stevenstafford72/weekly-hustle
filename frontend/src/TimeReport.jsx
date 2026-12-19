import "./TimeReport.css";
import { HOURS_IN_WEEK, formatHours, pieSlices, slicePath } from "./time";

const SIZE = 140; // sizes as in the T1 design
const CENTER = SIZE / 2;
const RADIUS = 58.5;

const ROWS = [
  { key: "free", label: "free" },
  { key: "work", label: "work" },
  { key: "sleep", label: "sleep" },
];

// "53.5 hours free, 65.5 work, 49 sleep, out of 168" so screen readers get
// every slice, plus the overage when the week is over-scheduled
function pieLabel(hours) {
  const n = (value) => Number(value.toFixed(1));
  const parts = [`${n(hours.free)} hours free`];
  if (hours.work > 0) parts.push(`${n(hours.work)} work`);
  parts.push(`${n(hours.sleep)} sleep`);
  const label = `Time this week: ${parts.join(", ")}, out of ${HOURS_IN_WEEK}`;
  return hours.over > 0 ? `${label}. Over-scheduled by ${n(hours.over)} hours` : label;
}

function Pie({ hours }) {
  return (
    <svg
      className="tr-pie"
      width={SIZE}
      height={SIZE}
      viewBox={`0 0 ${SIZE} ${SIZE}`}
      role="img"
      aria-label={pieLabel(hours)}
    >
      {pieSlices(hours).map((slice) => (
        <path
          key={slice.key}
          className={`tr-slice tr-slice--${slice.key}`}
          d={slicePath(CENTER, CENTER, RADIUS, slice.start, slice.end)}
        />
      ))}
    </svg>
  );
}

// Read-only time report: how the 168 hours of the week split into free, work
// and sleep. It only draws the hours it is given (see time.js).
export default function TimeReport({ hours, loading = false }) {
  if (loading) {
    return (
      <section className="time-report" aria-label="Time this week" aria-busy="true">
        <div className="tr-skeleton" aria-hidden="true">
          <div className="tr-sk-pie" />
          <div className="tr-col">
            <div className="tr-sk-bar tr-sk-big" />
            <div className="tr-sk-bar" />
            <div className="tr-sk-bar" />
          </div>
        </div>
      </section>
    );
  }

  const isOver = hours.over > 0;

  return (
    <section className="time-report" aria-label="Time this week">
      <Pie hours={hours} />
      <div className="tr-col">
        <div className="tr-headline">
          <span className={`tr-free${isOver ? " tr-free--over" : ""}`}>{formatHours(hours.free)}</span>
          <span className="tr-small">free this week</span>
        </div>
        {isOver && <div className="tr-warn">Over-scheduled by {formatHours(hours.over)}</div>}
        <div className="tr-key">
          {ROWS.filter((row) => row.key !== "work" || hours.work > 0).map((row) => (
            <div className="tr-key-row" key={row.key}>
              <i className={`tr-dot tr-slice--${row.key}`} />
              <b>{formatHours(hours[row.key])}</b>
              <span>{row.label}</span>
            </div>
          ))}
        </div>
        <div className="tr-note">Out of {HOURS_IN_WEEK} hours in a week</div>
      </div>
    </section>
  );
}
