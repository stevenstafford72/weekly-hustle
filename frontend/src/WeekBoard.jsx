
import { useState } from "react";
import "./WeekBoard.css";
import DayAdd from "./DayAdd";
import UndoToast from "./UndoToast";
import { cardKind, hustleCardVars } from "./hustleColor";
import { DAY_NAMES, getWeekStart, toDateString } from "./week";
import { dayItems, eventCardVars } from "./events";
import { shortRange } from "./timeLabel";

// A card's time text; AM/PM sits in its own span so narrow lanes can hide it.
// card-time--long marks labels with minutes on both ends (e.g. 10:30 – 12:30 PM).
function TimeText({ label }) {
  const long = (label.match(/:/g) || []).length > 1;
  return (
    <span className={`card-time${long ? " card-time--long" : ""}`}>
      {label.split(/( [AP]M)/).map((part, i) =>
        /[AP]M/.test(part) ? (
          <span className="ampm" key={i}>
            {part}
          </span>
        ) : (
          part
        )
      )}
    </span>
  );
}

// Helper Function to get today's date as a string in the format YYYY-MM-DD
function getToday() {
  return toDateString(new Date());
}

export default function WeekBoard({
  shifts = [],
  events = [],
  jobs = [],
  weekOf = new Date(),
  onCreateShift,
  onDeleteShift,
  onCreateEvent,
  onDeleteEvent,
  onCreateJob,
}) {
  // One pop-up open at a time: the date of the lane it is open in
  const [openDay, setOpenDay] = useState(null);
  const [toast, setToast] = useState(null); // { id, message, kind: "shift" | "event", itemId }

  const monday = getWeekStart(weekOf);
  const todayStr = getToday();

  const days = DAY_NAMES.map((name, i) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);

    const dateStr = toDateString(d);

    const dayShifts = shifts
      .filter((s) => s.shift_date === dateStr)
      .sort((a, b) =>
        (a.start_time ?? "99").localeCompare(
          b.start_time ?? "99"
        )
      );

    // Shifts and events in one lane, earliest first. Only shifts feed the totals below.
    const items = dayItems(dayShifts, events, dateStr);

    const totalMinutes = dayShifts.reduce(
      (sum, s) => sum + Number(s.planned_minutes || 0),
      0
    );

    const totalPay = dayShifts.reduce(
      (sum, s) =>
        sum +
        Number(s.pay_amount ?? s.pay ?? 0) +
        Number(s.tips ?? 0),
      0
    );

    return {
      name,
      date: d,
      dateStr,
      shifts: dayShifts,
      items,
      totalMinutes,
      totalPay,
      label: d.toLocaleDateString(undefined, { weekday: "long" }),
    };
  });



  return (

    
    <>
      <div className="board">

        {days.map((weekOf, index) => (
          <div
            className={[
              "column",
              weekOf.dateStr === todayStr && "today",
              // an open pop-up rises above the lanes next to it
              openDay === weekOf.dateStr && "is-open",
              // Fri-Sun pop-ups open to the left, so they never run off the screen
              index > 3 && "opens-left",
            ]
              .filter(Boolean)
              .join(" ")}
            key={weekOf.dateStr}
          >
            <div className="day-header">
              <div className="day-name">{weekOf.dateStr === todayStr ? "Today" : weekOf.name}</div>
              <div className="day-date">{weekOf.date.getDate()}</div>
            </div>

            <div className="cards">
              {weekOf.items.map(({ kind, item: s }) => {
                if (kind === "event") {
                  return (
                    <div className="card card--event" style={eventCardVars(s.color)} title={s.title} key={`event-${s.id}`}>
                      <button
                        className="card-delete"
                        aria-label={`Delete ${s.title}`}
                        onClick={() => onDeleteEvent(s.id)}
                      >
                        x
                      </button>
                      <TimeText label={shortRange(s.start_time, s.planned_minutes)} />
                      <span className="card-job">{s.title}</span>
                    </div>
                  );
                }

                const name = s.job_name ?? "Unknown";
                return (
                  <div
                    className={`card card--${cardKind(s)}`}
                    style={cardKind(s) === "hustle" ? hustleCardVars(s.job_color) : undefined}
                    title={name}
                    key={`shift-${s.id}`}
                  >
                    <button className="card-delete" aria-label={`Delete ${name}`} onClick={() => onDeleteShift(s.id)}>
                      x
                    </button>
                    <TimeText label={shortRange(s.start_time, s.planned_minutes)} />
                    <span className="card-job">{name}</span>
                  </div>
                );
              })}
            </div>

            <DayAdd
              dateStr={weekOf.dateStr}
              dayLabel={weekOf.label}
              jobs={jobs}
              open={openDay === weekOf.dateStr}
              onOpen={() => setOpenDay(weekOf.dateStr)}
              onClose={() => setOpenDay(null)}
              onCreateShift={onCreateShift}
              onCreateJob={onCreateJob}
              onCreateEvent={onCreateEvent}
              onAdded={({ message, kind, id }) => setToast({ id: Date.now(), message, kind, itemId: id })}
            />

            </div>
        
        ))}  
      </div>
      {toast && (
        <UndoToast
          key={toast.id}
          message={toast.message}
          onUndo={() => (toast.kind === "event" ? onDeleteEvent(toast.itemId) : onDeleteShift(toast.itemId))}
          onDismiss={() => setToast(null)}
        />
      )}
    </>
  );
}


