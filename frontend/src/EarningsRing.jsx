import { Check } from "lucide-react";
import { formatMoney, ringFraction } from "./earnings";

const SIZE = 140; // viewBox units; the CSS sets the size on screen
const STROKE = 9;
const RADIUS = 64;

// A progress ring: the projected money in the middle, the ring filled by how
// much of it is made. Once all of it is made, the ring turns green, the
// inside greys and a "Completed" check shows. It knows nothing about weeks, so a month or year view can
// use it too. The fill animation is in EarningsReport.css: it sweeps up from 0
// when the ring appears, and moves from where it is when the numbers change.
export default function EarningsRing({
  projectedCents,
  madeCents,
  tipsCents = 0, // the made tips: a slice of the fill
  caption,
  showTips = false, // the middle says the tips instead, and the pay steps back
  allTipsCents = 0,
  paycheckTipsCents = 0, // tips that come on the paycheck, not in the total
  settled = false, // the user switched views: don't replay the opening animation
}) {
  const percent = ringFraction(madeCents, projectedCents) * 100;
  // the tips are part of what is made: the last piece of the fill, in their own color
  const tips = percent > 0 ? Math.min(percent, (tipsCents / projectedCents) * 100) : 0;
  const done = percent === 100;
  const classes = ["er-ring", done && "er-ring--done", showTips && "er-ring--tips", settled && "is-settled"];
  return (
    <div
      className={classes.filter(Boolean).join(" ")}
      role="img"
      aria-label={
        showTips
          ? `${formatMoney(allTipsCents)} in tips`
          : `${formatMoney(madeCents)} earned of ${formatMoney(projectedCents)} projected${
              tips > 0 ? `, ${formatMoney(tipsCents)} of it tips` : ""
            }${done ? ", completed" : ""}`
      }
    >
      <svg viewBox={`0 0 ${SIZE} ${SIZE}`} aria-hidden="true">
        <g transform={`rotate(-90 ${SIZE / 2} ${SIZE / 2})`} fill="none" strokeWidth={STROKE} strokeLinecap="round">
          <circle className="er-ring-track" cx={SIZE / 2} cy={SIZE / 2} r={RADIUS} />
          {percent > 0 && (
            // pathLength makes the dash numbers plain percentages
            <circle
              className="er-ring-fill"
              cx={SIZE / 2}
              cy={SIZE / 2}
              r={RADIUS}
              pathLength="100"
              strokeDasharray="100"
              strokeDashoffset={100 - percent}
            />
          )}
          {tips > 0 && (
            <circle
              className="er-ring-tips"
              cx={SIZE / 2}
              cy={SIZE / 2}
              r={RADIUS}
              pathLength="100"
              strokeDasharray={`${tips} ${100 - tips}`}
              strokeDashoffset={tips - percent}
            />
          )}
        </g>
      </svg>
      <div className="er-ring-center">
        {showTips ? (
          <>
            <div className="er-ring-amount">{formatMoney(allTipsCents)}</div>
            <div className="er-ring-caption">{allTipsCents > 0 ? "tips" : "No tips yet"}</div>
            {paycheckTipsCents > 0 && (
              <div className="er-ring-caption">{formatMoney(paycheckTipsCents)} on paycheck</div>
            )}
          </>
        ) : (
          <>
            <div className="er-ring-amount">{formatMoney(projectedCents)}</div>
            {caption && <div className="er-ring-caption">{caption}</div>}
            {done && (
              <div className="er-ring-done">
                <Check aria-hidden="true" />
                Completed
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
