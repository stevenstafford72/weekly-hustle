import { useRef, useState } from "react";
import { DollarSign } from "lucide-react";
import "./MonthCalendar.css";
import { formatMoney } from "./earnings";
import { dayItems } from "./events";
import { nearestHustleColor } from "./hustleColor";
import { MAX_DOTS, calendarSources, dayMarks, monthWeeks } from "./month";
import { chipText, paydayKey } from "./paydayView";
import { shortRange } from "./timeLabel";
import useDismiss from "./useDismiss";
import usePopupPlacement from "./usePopupPlacement";
import { DAY_NAMES, toDateString } from "./week";

const dayName = (dateStr, options) => new Date(`${dateStr}T00:00:00`).toLocaleDateString("en-US", options);

// The color class and style of a line or dot: a job's own color, plain, or events
function look(kind, color) {
  if (kind === "events") return { name: "events" };
  return color ? { name: "job", style: { "--bar-color": color } } : { name: "plain" };
}

function Dot({ kind, color, line = false }) {
  const { name, style } = look(kind, color);
  return <i className={`${line ? "month-swatch" : "month-dot"} month-color--${name}`} style={style} aria-hidden="true" />;
}

// The tapped day's shifts, events and paydays, with the way into its week
function DayPopup({ ref, date, items, paydays, onOpenWeek }) {
  const title = dayName(date, { weekday: "short", month: "short", day: "numeric" });

  return (
    <div className="month-pop" ref={ref} role="dialog" aria-label={title}>
      <div className="month-pop-date">{title}</div>
      {items.length === 0 && paydays.length === 0 ? (
        <div className="month-pop-empty">Nothing planned</div>
      ) : (
        <ul>
          {paydays.map((p) => (
            <li key={paydayKey(p)}>
              <i className="month-dot month-color--payday" aria-hidden="true" />
              <span className="month-pop-name">Payday · {chipText(p)}</span>
            </li>
          ))}
          {items.map(({ kind, item }) => {
            const isEvent = kind === "event";
            const pay = isEvent ? null : (item.pay ?? item.pay_amount);
            const tips = isEvent ? 0 : Number(item.tips ?? 0);
            return (
              <li key={`${kind}-${item.id}`}>
                <Dot
                  kind={isEvent ? "events" : "job"}
                  color={!isEvent && item.job_color ? nearestHustleColor(item.job_color) : null}
                />
                <span className="month-pop-name">{isEvent ? item.title : item.job_name}</span>
                {pay != null && <b>{formatMoney(Number(pay) * 100)}</b>}
                <span className="month-pop-time">
                  {shortRange(item.start_time, item.planned_minutes)}
                  {tips > 0 && ` · + ${formatMoney(tips * 100)} tips`}
                </span>
              </li>
            );
          })}
        </ul>
      )}
      <button type="button" className="month-pop-open" onClick={() => onOpenWeek(date)}>
        Open week
      </button>
    </div>
  );
}

// The month at a glance. A dot for each job and event, a thin line for a salary
// job's days, a money mark on paydays. Days gone by are grey. No names in the
// days: hovering a mark names it, tapping a day lists it all.
export default function MonthCalendar({
  monthStart,
  shifts = [],
  events = [],
  jobs = [],
  paydays = [], // from GET /weekly-summary for the month
  today = new Date(), // a prop so tests can pick the day
  onOpenWeek,
  initialDay = null,
}) {
  const [picked, setPicked] = useState(initialDay);
  const ref = useRef(null);
  const anchorRef = useRef(null); // the tapped day, where the pop-up opens
  const popRef = useRef(null);
  const close = () => setPicked(null);
  useDismiss(ref, picked !== null, close);
  usePopupPlacement(anchorRef, popRef, picked, close);

  const todayStr = toDateString(today);
  const month = monthStart.slice(0, 7);
  const inMonth = (date) => date.startsWith(month);
  const worked = shifts.filter((s) => s.status !== "cancelled");
  const sources = calendarSources(worked, events, jobs);
  const key = sources.filter((source) => [...source.dates].some(inMonth));

  return (
    <div className="month" ref={ref}>
      {key.length > 0 && (
        <ul className="month-key" aria-label="Colors">
          {key.map((source) => (
            <li key={source.key}>
              <Dot kind={source.kind} color={source.color} line={source.salary} />
              {source.label}
            </li>
          ))}
          {paydays.length > 0 && (
            <li>
              <span className="month-mark month-pay month-color--payday" aria-hidden="true">
                <DollarSign />
              </span>
              Payday
            </li>
          )}
        </ul>
      )}
      <div className="month-grid">
        <div className="month-names" aria-hidden="true">
          {DAY_NAMES.map((name) => (
            <span key={name}>{name}</span>
          ))}
        </div>
        {monthWeeks(monthStart).map((week) => (
          <div className="month-week" key={week[0]}>
            {week.map((date, col) => {
              const items = dayItems(
                worked.filter((s) => s.shift_date === date),
                events,
                date
              );
              const paid = paydays.filter((p) => p.date === date);
              const names = items.map(({ kind, item }) => (kind === "event" ? item.title : item.job_name));
              const summary = [...(paid.length ? ["payday"] : []), ...names].join(", ") || "nothing planned";
              const { lines, dots } = dayMarks(date, sources, events);
              return (
                <button
                  type="button"
                  key={date}
                  className={[
                    "month-day",
                    col === 0 && "is-first",
                    col === 6 && "is-last",
                    !inMonth(date) && "is-outside",
                    date < todayStr && "is-past",
                    date === todayStr && "is-today",
                    date === picked && "is-picked",
                  ]
                    .filter(Boolean)
                    .join(" ")}
                  aria-label={`${dayName(date, { weekday: "long", month: "long", day: "numeric" })}: ${summary}`}
                  aria-expanded={date === picked}
                  onClick={(event) => {
                    anchorRef.current = event.currentTarget;
                    setPicked((current) => (current === date ? null : date));
                  }}
                >
                  <span className="month-day-top">
                    <span className="month-date">{Number(date.slice(8))}</span>
                    {paid.length > 0 && (
                      <span
                        className="month-mark month-pay month-color--payday"
                        data-tip={paid.map((p) => `Payday · ${chipText(p)}`).join(", ")}
                      >
                        <DollarSign aria-hidden="true" />
                      </span>
                    )}
                  </span>
                  <span className="month-dots">
                    {dots.slice(0, MAX_DOTS).map((dot) => {
                      const { name, style } = look(dot.kind, dot.color);
                      return (
                        <span
                          key={dot.key}
                          className={`month-mark month-mark--dot month-color--${name}`}
                          style={style}
                          data-tip={dot.label}
                        />
                      );
                    })}
                    {dots.length > MAX_DOTS && <span className="month-more">+{dots.length - MAX_DOTS}</span>}
                  </span>
                  <span className="month-lines">
                    {lines.map((line, i) => {
                      if (!line) return <span className="month-line-gap" key={i} />;
                      const { name, style } = look(line.kind, line.color);
                      // the line is rounded where a run of days begins and ends
                      const starts = col === 0 || !line.dates.has(week[col - 1]);
                      const ends = col === 6 || !line.dates.has(week[col + 1]);
                      return (
                        <span
                          key={line.key}
                          className={`month-mark month-line month-color--${name}${starts ? " starts" : ""}${ends ? " ends" : ""}`}
                          style={style}
                          data-tip={line.label}
                        />
                      );
                    })}
                  </span>
                </button>
              );
            })}
          </div>
        ))}
      </div>
      {picked && (
        <DayPopup
          ref={popRef}
          date={picked}
          items={dayItems(worked.filter((s) => s.shift_date === picked), events, picked)}
          paydays={paydays.filter((p) => p.date === picked)}
          onOpenWeek={onOpenWeek}
        />
      )}
    </div>
  );
}
