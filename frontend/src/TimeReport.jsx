import { useId, useState } from "react";
import { Minus, Plus } from "lucide-react";
import "./TimeReport.css";
import {
  MAX_SLEEP,
  MIN_SLEEP,
  PARTS,
  centerView,
  formatHours,
  ringSegments,
} from "./time";
import PillNav from "./PillNav";

// Same shape as the earnings ring (EarningsRing.jsx), split into parts
const SIZE = 140;
const STROKE = 9;
const RADIUS = 64;
const CIRCLE = { cx: SIZE / 2, cy: SIZE / 2, r: RADIUS, pathLength: 100 };

const TITLE = <h2 className="report-title">Time Breakdown</h2>;

function ringLabel(hours, period) {
  const n = (value) => Number(value.toFixed(1));
  const label =
    `Time this ${period}: ${n(hours.free)} hours free, ${n(hours.work)} work, ` +
    `${n(hours.events)} events, ${n(hours.sleep)} sleep, out of ${hours.days * 24}`;
  return hours.over > 0 ? `${label}. Over-scheduled by ${n(hours.over)} hours` : label;
}

// The hours of a week or month as one ring: work, events, sleep and free. The middle
// shows the picked part (work to begin with), picked on the ring or on the pill
// below. It only draws the hours it is given (see time.js).
export default function TimeReport({
  hours,
  sleepPerNight,
  onSleepChange,
  periodStart,
  period = "week",
  loading = false,
  initialSelected = "work",
}) {
  const [selected, setSelected] = useState(initialSelected);
  const maskId = useId();

  if (loading) {
    return (
      <section className="time-report" aria-label={`Time this ${period}`} aria-busy="true">
        {TITLE}
        <div className="tr-sk-ring" aria-hidden="true" />
      </section>
    );
  }

  const view = centerView(hours, selected, period);

  return (
    <section className="time-report" aria-label={`Time this ${period}`}>
      {TITLE}
      <div className="tr-ring">
        {/* keyed by start date, so another week or month sweeps in from empty */}
        <svg key={periodStart} viewBox={`0 0 ${SIZE} ${SIZE}`} role="img" aria-label={ringLabel(hours, period)}>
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
      <PillNav
        label="Part of the time"
        options={PARTS.map(({ key, label }) => ({ key, label, dot: `tr-part--${key}` }))}
        picked={selected}
        onPick={setSelected}
      />
    </section>
  );
}
