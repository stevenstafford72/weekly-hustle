import { useState } from "react";
import "./EarningsReport.css";
import EarningsBreakdown from "./EarningsBreakdown";
import EarningsRing from "./EarningsRing";
import PillNav from "./PillNav";
import { formatMoney, madeTipCents } from "./earnings";

const TITLE = <h2 className="report-title">Projected Earnings</h2>;

const VIEWS = [
  { key: "tips", label: "Tips", dot: "er-dot--tips" },
  { key: "earnings", label: "Earnings", dot: "er-dot--earnings" },
];

// The money ring with its pill: all earnings, or the tips alone
function EarningsDial({ summary, caption, initialView }) {
  const [view, setView] = useState(initialView);
  const [settled, setSettled] = useState(false);
  const { hustle } = summary;
  const jobs = summary.breakdown ?? [];
  const tipsOf = (list) => list.reduce((sum, job) => sum + job.tips_cents, 0);

  return (
    <>
      <EarningsBreakdown jobs={jobs}>
        <EarningsRing
          projectedCents={hustle.planned_cents}
          madeCents={hustle.made_cents}
          tipsCents={madeTipCents(jobs, hustle.made_cents)}
          caption={caption}
          showTips={view === "tips"}
          allTipsCents={tipsOf(jobs)}
          paycheckTipsCents={tipsOf(jobs.filter((job) => job.tips_on_check))}
          settled={settled}
        />
      </EarningsBreakdown>
      <PillNav
        label="Earnings or tips"
        options={VIEWS}
        picked={view}
        onPick={(key) => {
          setView(key);
          setSettled(true);
        }}
      />
    </>
  );
}

// Everything for the period, salary included. Only shown when there is salary:
// without it the ring already says the whole amount.
function AllEarnings({ summary, period }) {
  const { hustle, salary, total } = summary;
  if (!(salary?.shifts > 0)) return null;
  return (
    <div className="er-all">
      <h3 className="er-all-title">All earnings this {period}</h3>
      <div className="er-all-amount">{formatMoney(total.planned_cents)}</div>
      <div className="er-all-line">
        {total.made_cents < total.planned_cents ? `${formatMoney(total.made_cents)} earned` : "All earned"}
      </div>
      <div className="er-all-line">
        {formatMoney(hustle.planned_cents)} hustles · {formatMoney(salary.planned_cents)} salary
      </div>
    </div>
  );
}

// The money of a week or month, as one ring: what the shifts will pay if all
// are worked, filled by what is made so far. Hourly and per-shift jobs only: a
// salary doesn't change with the shifts picked up. It only draws the summary it
// is given (see earnings.js for the shape).
export default function EarningsReport({
  summary,
  status = "ready",
  onRetry,
  isSample = false,
  period = "week",
  showTotal = false, // also say what everything adds up to, salary included
  initialView = "earnings", // or "tips"
}) {
  const label = period === "month" ? "Monthly earnings" : "Weekly earnings";

  if (status === "loading") {
    return (
      <section className="earnings" aria-label={label} aria-busy="true">
        <div className="er-block">
          {TITLE}
          <div className="er-sk-ring" aria-hidden="true" />
        </div>
      </section>
    );
  }

  if (status === "error" || !summary) {
    return (
      <section className="earnings" aria-label={label}>
        {TITLE}
        <div className="er-error" role="alert">
          <span>{`Couldn't load this ${period}'s earnings.`}</span>
          <button type="button" className="er-retry" onClick={onRetry}>
            Retry
          </button>
        </div>
      </section>
    );
  }

  const { hustle, salary } = summary;
  // "earned" is only said while there is money left to make; a full ring says the rest
  let caption = null;
  // with the total below, a salary-only month must not claim there are no shifts at all
  if (hustle.shifts === 0) caption = showTotal && salary?.shifts > 0 ? "No hustle shifts" : "No shifts yet";
  else if (hustle.made_cents < hustle.planned_cents) caption = `${formatMoney(hustle.made_cents)} earned`;

  return (
    <section className="earnings" aria-label={label}>
      <div className="er-block">
        {TITLE}
        {/* keyed by start date, so another period sweeps up from 0, on Earnings */}
        <EarningsDial key={summary.start} summary={summary} caption={caption} initialView={initialView} />
      </div>
      {showTotal && <AllEarnings summary={summary} period={period} />}
      {isSample && <div className="er-sample">Sample data</div>}
    </section>
  );
}
