import "./EarningsReport.css";
import { formatMoney, ringFraction, visibleSections } from "./earnings";
import { formatPayday } from "./paySchedule";

const SIZE = 140; // sizes as in the T1 design
const STROKE = 9;
const RADIUS = 54;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

function Ring({ made, planned }) {
  const filled = ringFraction(made, planned) * CIRCUMFERENCE;
  return (
    <div
      className="er-ring"
      role="img"
      aria-label={`${formatMoney(made)} of ${formatMoney(planned)} hustle money made`}
    >
      <svg width={SIZE} height={SIZE} viewBox={`0 0 ${SIZE} ${SIZE}`} aria-hidden="true">
        <g transform={`rotate(-90 ${SIZE / 2} ${SIZE / 2})`} fill="none" strokeWidth={STROKE} strokeLinecap="round">
          <circle className="er-ring-track" cx={SIZE / 2} cy={SIZE / 2} r={RADIUS} />
          {filled > 0 && (
            <circle
              className="er-ring-fill"
              cx={SIZE / 2}
              cy={SIZE / 2}
              r={RADIUS}
              strokeDasharray={`${filled} ${CIRCUMFERENCE}`}
            />
          )}
        </g>
      </svg>
      <div className="er-ring-center">
        <div className="er-ring-amount">{formatMoney(planned)}</div>
        <div className="er-ring-label">Hustles</div>
      </div>
    </div>
  );
}

// Read-only weekly earnings report. It only draws the summary it is given
// (see earnings.js for the shape); the big numbers are always the plan and
// "made" is the smaller line under them.
export default function EarningsReport({ summary, status = "ready", onRetry, isSample = false }) {
  if (status === "loading") {
    return (
      <section className="earnings" aria-label="Weekly earnings" aria-busy="true">
        <div className="er-body er-skeleton" aria-hidden="true">
          <div className="er-sk-ring" />
          <div className="er-col">
            <div className="er-sk-bar er-sk-wide" />
            <div className="er-sk-bar" />
          </div>
          <div className="er-vrule" />
          <div className="er-total">
            <div className="er-sk-bar" />
            <div className="er-sk-bar er-sk-big" />
          </div>
        </div>
      </section>
    );
  }

  if (status === "error" || !summary) {
    return (
      <section className="earnings" aria-label="Weekly earnings">
        <div className="er-error" role="alert">
          <span>Couldn't load this week's earnings.</span>
          <button type="button" className="er-retry" onClick={onRetry}>
            Retry
          </button>
        </div>
      </section>
    );
  }

  const { hustle, salary, total } = summary;
  const paydays = summary.paydays ?? [];
  const show = visibleSections(summary);
  const stillToEarn = hustle.planned_cents - hustle.made_cents;

  return (
    <section className="earnings" aria-label="Weekly earnings">
      <div className="er-body">
        {show.ring && <Ring made={hustle.made_cents} planned={hustle.planned_cents} />}

        <div className="er-col">
          {show.ring && (
            <div>
              {show.hustleEmpty ? (
                <div className="er-headline er-small">No hustle shifts planned yet</div>
              ) : (
                <>
                  <div className="er-headline">
                    <span className="er-accent">{formatMoney(hustle.made_cents)}</span>{" "}
                    <span className="er-small">of {formatMoney(hustle.planned_cents)} made</span>
                  </div>
                  <div className="er-line">
                    {stillToEarn >= 0
                      ? `${formatMoney(stillToEarn)} still to earn`
                      : `${formatMoney(-stillToEarn)} above plan`}
                  </div>
                </>
              )}
            </div>
          )}

          {show.ring && show.salary && <div className="er-rule" />}

          {salary && (
            <div>
              <div className="er-eyebrow">Salary job</div>
              <div className="er-headline">
                {formatMoney(salary.workday_cents)} <span className="er-small">a workday</span>
              </div>
              <div className="er-line">
                {formatMoney(salary.made_cents)} of {formatMoney(salary.planned_cents)} this week
              </div>
            </div>
          )}

          {paydays.length > 0 && (
            <>
              {(show.ring || salary) && <div className="er-rule" />}
              <div className="er-paydays">
                <div className="er-eyebrow">{paydays.length === 1 ? "Payday this week" : "Paydays this week"}</div>
                {paydays.map((p) => (
                  <div className="er-line" key={`${p.job_id}-${p.date}`}>
                    <b>{formatPayday(p.date)}</b> · {p.job_name} ·{" "}
                    {p.received ? `${formatMoney(p.take_home_cents)} ✓` : `about ${formatMoney(p.estimate_cents)}`}
                  </div>
                ))}
              </div>
            </>
          )}
        </div>

        <div className="er-vrule" />

        <div className="er-total">
          <div className="er-eyebrow">Week total</div>
          <div className="er-total-amount">{formatMoney(total.planned_cents)}</div>
          <div className="er-line">
            <b>{formatMoney(total.made_cents)}</b> made so far
          </div>
        </div>
      </div>
      {isSample && <div className="er-sample">Sample data</div>}
    </section>
  );
}
