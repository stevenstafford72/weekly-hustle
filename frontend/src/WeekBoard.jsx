
import { useState } from "react";
import "./WeekBoard.css";
import DayAdd from "./DayAdd";
import UndoToast from "./UndoToast";
import HustleActions from "./HustleActions";
import { cardKind, hustleCardVars } from "./hustleColor";
import { DAY_NAMES, getWeekStart, toDateString } from "./week";
import { dayItems, eventCardVars, eventEnd } from "./events";

// Helper Function to format a time string (HH:MM) into a 12-hour format with am/pm
function formatTime(t) {
  if (!t) return "";

  const [h, m] = t.slice(0, 5).split(":").map(Number);
  const suffix = h >= 12 ? " PM" : " AM";
  const hour12 = h % 12 || 12;

  return m
    ? `${hour12}:${String(m).padStart(2, "0")}${suffix}`
    : `${hour12}:${String("00")}${suffix}`;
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
  onDeleteJob,
  onUpdateJob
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

        {days.map((weekOf) => (
          <div
            className={`column ${
              weekOf.dateStr === todayStr ? "today" : ""
            }`}
            key={weekOf.dateStr}
          >
            <div className="day-header">
              <div className="display-flex">
              <div className="day-name">{weekOf.dateStr === todayStr ? "Today": weekOf.name}</div>

              <div className="day-date">
                {weekOf.date.getDate()}
              </div>
              </div>
            </div>

            <div className="cards">
              {weekOf.items.map(({ kind, item: s }) => {
                if (kind === "event") {
                  return (
                    <div className="card card--event" style={eventCardVars(s.color)} key={`event-${s.id}`}>
                      <button
                        className="card-delete"
                        aria-label={`Delete ${s.title}`}
                        onClick={() => onDeleteEvent(s.id)}
                      >
                        x
                      </button>

                      <div className="card-top">
                        <div className="card-time">
                          {`${formatTime(s.start_time)} - ${formatTime(eventEnd(s))}`}
                        </div>
                      </div>

                      <div className="card-job">{s.title}</div>
                    </div>
                  );
                }

                return (
                  <div
                    className={`card card--${cardKind(s)}`}
                    style={cardKind(s) === "hustle" ? hustleCardVars(s.job_color) : undefined}
                    key={`shift-${s.id}`}
                  >
                    <button className="card-delete" onClick={() => onDeleteShift(s.id)}>
                      x
                    </button>  
                    
                   <div className="card-top">
                <div className="card-time">
                  {s.start_time
                    ? `${formatTime(s.start_time)} - ${formatTime(s.end_time)}`
                    : "No time set"}
                </div>
              </div>
             
              <div className="card-job">{s.job_name ?? "Unknown"}</div>
              
                    {/* Displays the pay amount for the shift */}
                     {/* <div className="card-pay">
                      $
                      {Number(
                        s.pay_amount ?? s.pay ?? 0
                      ).toFixed(2)}
                    </div> */}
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
        <HustleActions jobs={jobs} onCreateShift={onCreateShift} onCreateJob={onCreateJob} onDeleteJob={onDeleteJob} onUpdateJob={onUpdateJob} />
    </>
  );
}


