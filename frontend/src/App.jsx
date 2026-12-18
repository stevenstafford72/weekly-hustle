import WeekBoard from "./WeekBoard";
import { useState, useEffect } from "react";
import { getJobs, getShifts, createShift, deleteShift, createJob, deleteJob, updateJob } from "./api";
import { ArrowLeft, ArrowRight } from "lucide-react";
import ThemeToggle from "./ThemeToggle";

import "./App.css";



function toDateString(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  // Construct the date string in the format YYYY-MM-DD
  return `${y}-${m}-${day}`;
}

function getWeekRange(date = new Date()) {
  // Weeks run Sunday to Saturday
  const sunday = new Date(date);
  sunday.setDate(sunday.getDate() - sunday.getDay());
  const saturday = new Date(sunday);
  saturday.setDate(saturday.getDate() + 6);
  return { start: toDateString(sunday), end: toDateString(saturday) };
}


const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function ordinal(n) {
  // 11th, 12th, 13th are special cases
  if (n % 100 >= 11 && n % 100 <= 13) return `${n}th`;
  const suffix = { 1: "st", 2: "nd", 3: "rd" }[n % 10] || "th";
  return `${n}${suffix}`;
}

// Turns "2026-10-19", "2026-10-25" into "Oct 19 – 25, 2026"
function formatWeekRange(start, end) {
  const [startYear, startMonth, startDay] = start.split("-").map(Number);
  const [endYear, endMonth, endDay] = end.split("-").map(Number);

  const startText = `${MONTHS[startMonth - 1]} ${startDay}`;
  // Only repeat the month if the week crosses into a new one
  const endText = startMonth === endMonth
    ? endDay
    : `${MONTHS[endMonth - 1]} ${endDay}`;

  if (startYear !== endYear) {
    return `${startText} ${startYear} – ${endText}, ${endYear}`;
  }
  return `${startText} – ${endText}, ${endYear}`;
}

function App() {
  const [shifts, setShifts] = useState([]);
  const [jobs, setJobs] = useState([]);
  const [weekRange, setWeekRange] = useState(getWeekRange());

  const { start, end } = weekRange;
  function weekStart() {
    const newStart = new Date(start + "T00:00:00");
    newStart.setDate(newStart.getDate() - 7);
    const newEnd = new Date(newStart);
    newEnd.setDate(newEnd.getDate() + 6);
    setWeekRange({ start: toDateString(newStart), end: toDateString(newEnd) });
  }
  function weekEnd() {
    const newStart = new Date(start + "T00:00:00");
    newStart.setDate(newStart.getDate() + 7);
    const newEnd = new Date(newStart);
    newEnd.setDate(newEnd.getDate() + 6);
    setWeekRange({ start: toDateString(newStart), end: toDateString(newEnd) });
  }

    useEffect(() => {
      getJobs().then(setJobs);
      getShifts(start, end).then(setShifts);
    }, [start, end]);

  async function handleCreateShift(shift) {
    await createShift(shift);
    const updated = await getShifts(start, end);
    setShifts(updated);
  }
  async function handleDeleteShift(shift) {
    await deleteShift(shift);
    const updated = await getShifts(start, end);
    setShifts(updated);
  }
  async function handleCreateJobs(job) {
    await createJob(job);
    const updated = await getJobs();
    setJobs(updated);
  }
  async function handleUpdateJobs(id, job){
    await updateJob(id, job);
    const updated = await getJobs();
    setJobs(updated);
  }
  async function handleDeleteJobs(id) {
    await deleteJob(id);
    const updated = await getJobs();
    setJobs(updated);
    const updatedShifts = await getShifts(start, end);
    setShifts(updatedShifts);
  }

    return (
    <div className="app">
      <header className="app-header">
        <div className="header-left">
          <div className="title-group">
            <h1 className="app-title">Weekly Hustle</h1>
            <h2 className="week-range-mobile">{formatWeekRange(start, end)}</h2>
          </div>
          <nav className="app-tabs" aria-label="Main">
            <button className="app-tab app-tab-active" aria-current="page">Week</button>
            {/* Placeholders until the other pages are decided */}
            <button className="app-tab" disabled>Tab 2</button>
            <button className="app-tab" disabled>Tab 3</button>
          </nav>
        </div>
        <div className="header-right">
          <div className="week-navigation">
            <button className="week-navigation-button" onClick={weekStart}><ArrowLeft /></button>
            <h2 className="week-range-desktop">{formatWeekRange(start, end)}</h2>
            <button className="week-navigation-button" onClick={weekEnd}><ArrowRight /></button>
          </div>
          <ThemeToggle />
        </div>
      </header>

      <WeekBoard
        weekOf={new Date(weekRange.start + "T00:00:00")}
        shifts={shifts}
        jobs={jobs}
        onCreateShift={handleCreateShift}
        onDeleteShift={handleDeleteShift}
        onCreateJob={handleCreateJobs}
        onDeleteJob={handleDeleteJobs}
        onUpdateJob={handleUpdateJobs}
/>
    </div>
  );
}

export default App;