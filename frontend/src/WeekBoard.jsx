
import "./WeekBoard.css";
import HustleActions from "./HustleActions";
import { cardKind, hustleCardVars } from "./hustleColor";
import { DAY_NAMES, getWeekStart, toDateString } from "./week";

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
  onCreateJob,
  onDeleteJob,
  onUpdateJob
}) {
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

    // Blocked time for this day; drawn on the board in #79
    const dayEvents = events.filter((e) => e.event_date === dateStr);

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
      events: dayEvents,
      totalMinutes,
      totalPay,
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
              {weekOf.shifts.map((s) => {
                return (
                  <div
                    className={`card card--${cardKind(s)}`}
                    style={cardKind(s) === "hustle" ? hustleCardVars(s.job_color) : undefined}
                    key={s.id}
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

            </div>
        
        ))}  
      </div>
        <HustleActions jobs={jobs} onCreateShift={onCreateShift} onCreateJob={onCreateJob} onDeleteJob={onDeleteJob} onUpdateJob={onUpdateJob} />
    </>
  );
}


