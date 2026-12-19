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

function Pie({ hours }) {
  return (
    <svg
      className="tr-pie"
      width={SIZE}
      height={SIZE}
      viewBox={`0 0 ${SIZE} ${SIZE}`}
      aria-hidden="true"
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
export default function TimeReport({ hours }) {
  return (
    <section className="time-report" aria-label="Time this week">
      <Pie hours={hours} />
      <div className="tr-col">
        <div className="tr-headline">
          <span className="tr-free">{formatHours(hours.free)}</span>
          <span className="tr-small">free this week</span>
        </div>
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
