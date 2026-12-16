
import "./WeekBoard.css";
import HustleActions from "./HustleActions";
import { useState } from "react";
import { Circle, CircleAlertIcon, CircleCheckBigIcon, CircleCheckIcon } from "lucide-react";



// Dot color for jobs that have no color set (matches the Gray swatch)
const DEFAULT_JOB_COLOR = "#8a8f98";

const DAY_NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];


// Helper Function to find the Monday of the week for todays date unless another date is provided as an argument
function getMonday(date) {
  // Create a new Date object based on the provided date or today if nothing is provided
  const d = new Date(date);
  // Calculate the number of days since the last Monday
  const daysSinceMonday = (d.getDay() + 6) % 7;

  // Subtract the number of days since Monday to get the date of the most recent Monday
  d.setDate(d.getDate() - daysSinceMonday);
  // Reset the time to the start of the day
  d.setHours(0, 0, 0, 0);

  // Return the calculated Monday date
  return d;
}

function toDateKey(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

// Helper Function to convert a Date object to a string in the format YYYY-MM-DD
function toDateString(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  // Construct the date string in the format YYYY-MM-DD
  return `${y}-${m}-${day}`;

function formatWeekRange(monday) {
  const m = String(monday.getMonth() + 1).padStart(2, "0");

  return `${m} ${monday.getDate()} – ${monday.getDate() + 6}`;
}


}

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

function formatMinutes(minutes) {
  if (!minutes) return "";
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return `${hours}h ${mins}m`;
}

// Helper Function to get today's date as a string in the format YYYY-MM-DD
function getToday() {
  return toDateString(new Date());
}




// Helper Function to format a duration in minutes into a human-readable string (e.g., "2h 30m")
export default function WeekBoard({
  shifts = [],
  jobs = [],
  weekOf = new Date(),
  onCreateShift,
  onDeleteShift,
  onCreateJob,
  onDeleteJob,
  onUpdateJob
}) {
  const monday = getMonday(weekOf);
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
      
      ((a, b) =>
        (a.end_time ?? "99").localeCompare(
          b.end_time ?? "99"
        )
      );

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
                {weekOf.date.toLocaleDateString("en-US", {
                  month: "short",
                  day: "numeric",
                })}
              </div>
              </div>
              <div className="day-separator"></div>
            </div>

            <div className="cards">
              {weekOf.shifts.map((s) => {
                return (
                  <div
                    className="card"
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
                <div className="card-hours">{(s.planned_minutes /60)}h</div>
              </div>
             
              <div className="card-job">
                <span className="dot" style={{ "--dot": s.job_color || DEFAULT_JOB_COLOR }} aria-hidden="true" />
                {s.job_name ?? "Unknown"}
              </div>
              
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


