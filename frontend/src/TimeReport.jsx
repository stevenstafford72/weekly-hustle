import { useId, useState } from "react";
import { Minus, Plus } from "lucide-react";
import "./TimeReport.css";
import {
  HOURS_IN_WEEK,
  MAX_SLEEP,
  MIN_SLEEP,
  PARTS,
  centerView,
  formatHours,
  ringSegments,
} from "./time";

// Same shape as the earnings ring (EarningsRing.jsx), split into parts
const SIZE = 140;
const STROKE = 9;
const RADIUS = 64;
const CIRCLE = { cx: SIZE / 2, cy: SIZE / 2, r: RADIUS, pathLength: 100 };

const TITLE = <h2 className="report-title">Time Breakdown</h2>;

function ringLabel(hours) {
  const n = (value) => Number(value.toFixed(1));
  const label =
    `Time this week: ${n(hours.free)} hours free, ${n(hours.work)} work, ` +
    `${n(hours.events)} events, ${n(hours.sleep)} sleep, out of ${HOURS_IN_WEEK}`;
  return hours.over > 0 ? `${label}. Over-scheduled by ${n(hours.over)} hours` : label;
}

// The week's 168 hours as one ring: work, events, sleep and free. The middle
// shows the picked part (work to begin with), picked on the ring or on the pill
// below. It only draws the hours it is given (see time.js).
export default function TimeReport({
  hours,
  sleepPerNight,
  onSleepChange,
  weekStart,
  loading = false,
  initialSelected = "work",
}) {
  const [selected, setSelected] = useState(initialSelected);
  const maskId = useId();

  if (loading) {
    return (
      <section className="time-report" aria-label="Time this week" aria-busy="true">
        {TITLE}
        <div className="tr-sk-ring" aria-hidden="true" />
      </section>
    );
  }

  const view = centerView(hours, selected);
  const picked = PARTS.findIndex((p) => p.key === selected);

  return (
    <section className="time-report" aria-label="Time this week">
      {TITLE}
      <div className="tr-ring">
        {/* keyed by week, so another week sweeps in from empty again */}
        <svg key={weekStart} viewBox={`0 0 ${SIZE} ${SIZE}`} role="img" aria-label={ringLabel(hours)}>
          <g transform={`rotate(-90 ${SIZE / 2} ${SIZE / 2})`} fill="none" strokeWidth={STROKE}>
            <mask id={maskId}>
              <circle className="tr-sweep" {...CIRCLE} stroke="white" strokeWidth={STROKE * 2} strokeDasharray="100" />
            </mask>
            <g mask={`url(#${maskId})`}>
              {ringSegments(hours).map((s) => (
                <circle
                  key={s.key}
                  className={`tr-segment tr-part--${s.key}${selected !== s.key ? " is-dimmed" : ""}`}
                  {...CIRCLE}
                  strokeDasharray={`${s.length} ${100 - s.length}`}
                  strokeDashoffset={-s.start}
                  onClick={() => setSelected(s.key)}
                />
              ))}
            </g>
          </g>
        </svg>
        <div className="tr-center" aria-live="polite">
          <div className={`tr-amount${view.key === "free" && hours.over > 0 ? " tr-amount--over" : ""}`}>
            {view.amount}
          </div>
          <div className="tr-label">{view.label}</div>
          {view.details.map((line) => (
            <div className={`tr-detail${line.endsWith(" over") ? " tr-detail--over" : ""}`} key={line}>
              {line}
            </div>
          ))}
          {selected === "sleep" && (
            <div className="tr-stepper">
              <button
                type="button"
                aria-label="Less sleep"
                disabled={sleepPerNight <= MIN_SLEEP}
                onClick={() => onSleepChange(sleepPerNight - 1)}
              >
                <Minus aria-hidden="true" />
              </button>
              <span>{formatHours(sleepPerNight)}/night</span>
              <button
                type="button"
                aria-label="More sleep"
                disabled={sleepPerNight >= MAX_SLEEP}
                onClick={() => onSleepChange(sleepPerNight + 1)}
              >
                <Plus aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
      </div>
      <div className="tr-key">
        {/* slides under the picked word */}
        <span className="tr-slider" style={{ transform: `translateX(${picked * 100}%)` }} aria-hidden="true" />
        {PARTS.map(({ key, label }) => (
          <button
            type="button"
            key={key}
            className="tr-key-item"
            aria-pressed={selected === key}
            onClick={() => setSelected(key)}
          >
            <i className={`tr-dot tr-part--${key}`} />
            {label}
          </button>
        ))}
      </div>
    </section>
  );
}
