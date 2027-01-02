import { useRef, useState } from "react";
import { formatMoney } from "./earnings";
import useDismiss from "./useDismiss";
import usePopupPlacement from "./usePopupPlacement";

// Wraps the earnings ring: tapping it shows, per job, the amount and tips that
// make up the number. It opens where all of it is on screen. Closed again by
// tapping the ring or elsewhere, Escape, or scrolling the page.
export default function EarningsBreakdown({ jobs, children, initialOpen = false }) {
  const [open, setOpen] = useState(initialOpen);
  const ref = useRef(null);

  const popRef = useRef(null);
  useDismiss(ref, open, () => setOpen(false));

  usePopupPlacement(ref, popRef, open && jobs, () => setOpen(false));

  if (jobs.length === 0) return children;

  // the text takes the ring's color: green once completed (see the CSS)
  return (
    <div className="er-breakdown" ref={ref}>
      {children}
      <button
        type="button"
        className="er-hit"
        aria-label="Earnings breakdown"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
      />
      {open && (
        <ul className="er-pop" ref={popRef}>
          {jobs.map((job) => (
            <li key={job.job_id}>
              <span className="er-pop-name">{job.job_name}</span>
              <span className="er-pop-amount">{formatMoney(job.amount_cents)}</span>
              {job.tips_cents > 0 && (
                <span className="er-pop-tips">
                  + {formatMoney(job.tips_cents)} tips{job.tips_on_check ? " on paycheck" : ""}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
