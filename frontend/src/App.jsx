import WeekBoard from "./WeekBoard";
import { useState, useEffect, useMemo } from "react";
import { getJobs, getShifts, getEvents, createEvent, deleteEvent, createShift, deleteShift, createJob, deleteJob, updateJob } from "./api";
import { ArrowLeft, ArrowRight } from "lucide-react";
import ThemeToggle from "./ThemeToggle";
import Logo from "./Logo";
import SettingsMenu from "./SettingsMenu";
import { signOut } from "./supabase";
import ManageHustlesPortal from "./ManageHustlesPortal";
import { getWeekRange, toDateString } from "./week";
import EarningsReport from "./EarningsReport";
import TimeReport from "./TimeReport";
import { weekHours } from "./time";
import { sampleScenario, sampleStatus, sampleSummary } from "./earnings";

import "./App.css";


const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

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

function App({ email }) {
  const [shifts, setShifts] = useState([]);
  const [jobs, setJobs] = useState([]);
  // Blocked time for the shown week. Only the board uses it: the reports
  // get shifts only, so events never change money or work hours.
  const [events, setEvents] = useState([]);
  const [showManageHustles, setShowManageHustles] = useState(false);
  const [weekRange, setWeekRange] = useState(getWeekRange());
  // start date of the week whose shifts are in `shifts`; differs while loading
  const [loadedStart, setLoadedStart] = useState(null);

  const { start, end } = weekRange;
  const hours = useMemo(() => weekHours(shifts), [shifts]);
  // Sample numbers until GET /weekly-summary exists (see #63, #64)
  const summary = useMemo(
    () => sampleSummary(start, { scenario: sampleScenario(window.location.search) }),
    [start]
  );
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
      getShifts(start, end)
        .then(setShifts)
        .finally(() => setLoadedStart(start));
      // Events load on their own, so a failure here can't hide the shifts
      getEvents(start, end)
        .then(setEvents)
        .catch(() => setEvents([]));
    }, [start, end]);

  async function handleCreateShift(shift) {
    const saved = await createShift(shift);
    const updated = await getShifts(start, end);
    setShifts(updated);
    return saved;
  }
  async function handleDeleteShift(shift) {
    try {
      await deleteShift(shift);
    } finally {
      // refetch even if it was already gone, so the board matches the database
      const updated = await getShifts(start, end);
      setShifts(updated);
    }
  }
  async function handleCreateEvent(event) {
    const saved = await createEvent(event);
    setEvents(await getEvents(start, end));
    return saved;
  }
  async function handleDeleteEvent(id) {
    try {
      await deleteEvent(id);
    } finally {
      // refetch even if it was already gone, so the board matches the database
      setEvents(await getEvents(start, end));
    }
  }
  async function handleCreateJobs(job) {
    const saved = await createJob(job);
    const updated = await getJobs();
    setJobs(updated);
    return saved;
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
          <Logo className="app-logo" />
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
          <SettingsMenu email={email} onManageHustles={() => setShowManageHustles(true)} onSignOut={signOut} />
        </div>
      </header>

      <WeekBoard
        weekOf={new Date(weekRange.start + "T00:00:00")}
        shifts={shifts}
        events={events}
        jobs={jobs}
        onCreateShift={handleCreateShift}
        onDeleteShift={handleDeleteShift}
        onCreateEvent={handleCreateEvent}
        onDeleteEvent={handleDeleteEvent}
        onCreateJob={handleCreateJobs}
      />
      {showManageHustles && (
        <ManageHustlesPortal
          jobs={jobs}
          onCreateJob={handleCreateJobs}
          onUpdateJob={handleUpdateJobs}
          onDeleteJob={handleDeleteJobs}
          onClose={() => setShowManageHustles(false)}
        />
      )}
      <div className="reports">
        <EarningsReport
          summary={summary}
          status={sampleStatus(window.location.search)}
          onRetry={() => window.location.assign(window.location.pathname)}
          isSample
        />
        <div className="reports-divider" />
        <TimeReport hours={hours} loading={loadedStart !== start} />
      </div>
    </div>
  );
}

export default App;