import "./EarningsReport.css";
import EarningsBreakdown from "./EarningsBreakdown";
import EarningsRing from "./EarningsRing";
import { formatMoney } from "./earnings";

const TITLE = <h2 className="report-title">Projected Earnings</h2>;

// The week's money under the board, as one ring: what the shifts will pay if all
// are worked, filled by what is made so far. Hourly and per-shift jobs only: a
// salary doesn't change with the shifts picked up. It only draws the summary it
// is given (see earnings.js for the shape).
export default function EarningsReport({ summary, status = "ready", onRetry, isSample = false }) {
  if (status === "loading") {
    return (
      <section className="earnings" aria-label="Weekly earnings" aria-busy="true">
        <div className="er-block">
          {TITLE}
          <div className="er-sk-ring" aria-hidden="true" />
        </div>
      </section>
    );
  }

  if (status === "error" || !summary) {
    return (
      <section className="earnings" aria-label="Weekly earnings">
        {TITLE}
        <div className="er-error" role="alert">
          <span>Couldn't load this week's earnings.</span>
          <button type="button" className="er-retry" onClick={onRetry}>
            Retry
          </button>
        </div>
      </section>
    );
  }

  const { hustle } = summary;
  // "earned" is only said while there is money left to make; a full ring says the rest
  let caption = null;
  if (hustle.shifts === 0) caption = "No shifts yet";
  else if (hustle.made_cents < hustle.planned_cents) caption = `${formatMoney(hustle.made_cents)} earned`;

  return (
    <section className="earnings" aria-label="Weekly earnings">
      <div className="er-block">
        {TITLE}
        {/* keyed by week, so another week sweeps up from 0 again and closes the pop-up */}
        <EarningsBreakdown key={summary.start} jobs={summary.breakdown ?? []}>
          <EarningsRing projectedCents={hustle.planned_cents} madeCents={hustle.made_cents} caption={caption} />
        </EarningsBreakdown>
      </div>
      {isSample && <div className="er-sample">Sample data</div>}
    </section>
  );
}
