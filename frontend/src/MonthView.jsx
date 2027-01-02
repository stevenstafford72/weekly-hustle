import { useEffect, useMemo, useState } from "react";
import { fillSchedule, getEvents, getShifts, getWeeklySummary } from "./api";
import EarningsReport from "./EarningsReport";
import MonthCalendar from "./MonthCalendar";
import { monthRange, monthWeeks } from "./month";
import { timeSplit } from "./time";
import TimeReport from "./TimeReport";
import { toDateString } from "./week";

// The Monthly Hustle page: the calendar and the same two rings as the week, for
// the whole month, laid out to fit one screen (App.css). It loads its own month; `jobs` and `refreshKey` changing
// (a hustle was edited) make it load again.
export default function MonthView({ monthStart, jobs, refreshKey, sleepPerNight, onSleepChange, onOpenWeek }) {
  const [data, setData] = useState(null); // { monthStart, shifts, events, summary } or { monthStart, failed }
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let current = true;
    const today = toDateString(new Date());
    // the calendar also shows the neighbor months' days in its first and last week
    const weeks = monthWeeks(monthStart);
    const [from, to] = [weeks[0][0], weeks.at(-1)[6]];
    const { start, end } = monthRange(monthStart);

    // weekly schedules make their shifts first; a failed fill must not hide the month
    fillSchedule(today)
      .catch(() => {})
      .then(() =>
        Promise.all([getShifts(from, to), getEvents(from, to).catch(() => []), getWeeklySummary(start, end, today)])
      )
      .then(([shifts, events, summary]) => current && setData({ monthStart, shifts, events, summary }))
      .catch(() => current && setData({ monthStart, failed: true }));

    return () => {
      current = false;
    };
  }, [monthStart, jobs, refreshKey, attempt]);

  const ready = data?.monthStart === monthStart;
  const loaded = ready && !data.failed ? data : null;

  const hours = useMemo(() => {
    const { start, end, days } = monthRange(monthStart);
    const inMonth = (date) => date >= start && date <= end;
    return timeSplit(
      (loaded?.shifts ?? []).filter((s) => inMonth(s.shift_date)),
      (loaded?.events ?? []).filter((e) => inMonth(e.event_date)),
      { sleepPerNight, days }
    );
  }, [loaded, monthStart, sleepPerNight]);

  if (ready && data.failed) {
    return (
      <div className="month-error" role="alert">
        <span>Couldn't load this month.</span>
        <button
          type="button"
          className="er-retry"
          onClick={() => {
            setData(null);
            setAttempt((n) => n + 1);
          }}
        >
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className="month-page">
      <MonthCalendar
        key={monthStart}
        monthStart={monthStart}
        shifts={loaded?.shifts}
        events={loaded?.events}
        jobs={jobs}
        paydays={loaded?.summary.paydays}
        onOpenWeek={onOpenWeek}
      />
      <div className="reports">
        <EarningsReport
          summary={loaded?.summary}
          status={loaded ? "ready" : "loading"}
          period="month"
          showTotal
        />
        <TimeReport
          hours={hours}
          sleepPerNight={sleepPerNight}
          onSleepChange={onSleepChange}
          periodStart={monthStart}
          period="month"
          loading={!loaded}
        />
      </div>
    </div>
  );
}
