import WeekBoard from "./WeekBoard";
import { useState, useEffect, useMemo } from "react";
import { getJobs, getShifts, getEvents, createEvent, deleteEvent, createShift, deleteShift, updateShift, updateEvent, createJob, deleteJob, updateJob, fillSchedule, getWeeklySummary, savePayday, clearPayday } from "./api";
import { ArrowLeft, ArrowRight } from "lucide-react";
import Logo from "./Logo";
import SettingsMenu from "./SettingsMenu";
import { signOut } from "./supabase";
import ManageHustlesPortal from "./ManageHustlesPortal";
import { getWeekRange, toDateString } from "./week";
import { toHHMM } from "./timePicker";
import EarningsReport from "./EarningsReport";
import TimeReport from "./TimeReport";
import WeekRange from "./WeekRange";
import MonthView from "./MonthView";
import { addMonths, monthForWeek, monthLabel, monthStartOf } from "./month";
import { clampSleep, loadSleep, saveSleep, timeSplit } from "./time";
import { sampleScenario, sampleStatus, sampleSummary } from "./earnings";

import "./App.css";


function App({ email }) {
  const [shifts, setShifts] = useState([]);
  const [jobs, setJobs] = useState([]);
  // Blocked time for the shown week. The board and the time report use it;
  // events never change money or work hours.
  const [events, setEvents] = useState([]);
  const [showManageHustles, setShowManageHustles] = useState(false);
  const [weekRange, setWeekRange] = useState(getWeekRange());
  // start date of the week whose shifts are in `shifts`; differs while loading
  const [loadedStart, setLoadedStart] = useState(null);
  const [view, setView] = useState("week"); // which tab is open: "week" | "month"
  const [monthStart, setMonthStart] = useState(() => monthStartOf());
  // the day "Open week" was pressed on, so a phone shows that day
  const [openedDay, setOpenedDay] = useState(null);
  const isMonth = view === "month";

  const { start, end } = weekRange;
  const [sleepPerNight, setSleepPerNight] = useState(() => loadSleep());
  const hours = useMemo(
    // events of the week just left stay in state until the new ones load
    () => timeSplit(shifts, events.filter((e) => e.event_date >= start && e.event_date <= end), { sleepPerNight }),
    [shifts, events, start, end, sleepPerNight]
  );
  function handleSleepChange(value) {
    const next = clampSleep(value);
    setSleepPerNight(next);
    saveSleep(next);
  }
  // Real money from GET /weekly-summary. "?sample=..." in the URL still previews
  // the sample scenarios for design work.
  const sampleMode = /[?&]sample=/.test(window.location.search);
  const [realSummary, setRealSummary] = useState(null);
  const [summaryStatus, setSummaryStatus] = useState("loading");
  const [summaryTry, setSummaryTry] = useState(0);
  const sample = useMemo(
    () => sampleSummary(start, { scenario: sampleScenario(window.location.search) }),
    [start]
  );
  const summary = sampleMode ? sample : realSummary;
  const reportStatus = sampleMode ? sampleStatus(window.location.search) : summaryStatus;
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

  function showWeek() {
    setOpenedDay(null);
    setView("week");
  }
  function showMonth() {
    if (!isMonth) setMonthStart(monthForWeek(start));
    setView("month");
  }
  function openWeekOf(date) {
    setWeekRange(getWeekRange(new Date(date + "T00:00:00")));
    setOpenedDay(date);
    setView("week");
  }
  const previous = () => (isMonth ? setMonthStart((m) => addMonths(m, -1)) : weekStart());
  const next = () => (isMonth ? setMonthStart((m) => addMonths(m, 1)) : weekEnd());

    useEffect(() => {
      getJobs().then(setJobs);
      // Weekly schedules make their shifts first, so this week already has them.
      // A failed fill must never hide the board, so it is ignored.
      fillSchedule(toDateString(new Date()))
        .catch(() => {})
        .then(() => getShifts(start, end))
        .then(setShifts)
        .finally(() => setLoadedStart(start));
      // Events load on their own, so a failure here can't hide the shifts
      getEvents(start, end)
        .then(setEvents)
        .catch(() => setEvents([]));
    }, [start, end]);

  // The money follows the shifts: every time they change (load, add, edit, delete)
  // or the week changes, ask the backend again.
  useEffect(() => {
    if (sampleMode) return undefined;
    let current = true;
    getWeeklySummary(start, end, toDateString(new Date()))
      .then((result) => {
        if (!current) return;
        setRealSummary(result);
        setSummaryStatus("ready");
      })
      .catch(() => {
        if (current) setSummaryStatus("error");
      });
    return () => {
      current = false;
    };
  }, [start, end, shifts, summaryTry, sampleMode]);

  // What you took home on a payday: save it, then the summary is asked again
  async function handleSavePayday(payday, body) {
    await savePayday(payday.job_id, payday.date, body);
    setSummaryTry((n) => n + 1);
  }
  async function handleClearPayday(payday) {
    await clearPayday(payday.job_id, payday.date);
    setSummaryTry((n) => n + 1);
  }

  function retrySummary() {
    setSummaryStatus("loading");
    setSummaryTry((n) => n + 1);
  }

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
  // A card's pop-up saved new hours. A shift changes only its times (pay, tips
  // and status stay as they are); an event is sent whole, as PUT /events wants.
  async function handleEditItem(kind, item, startMin, length, money) {
    if (kind === "event") {
      await updateEvent(item.id, {
        title: item.title,
        event_date: item.event_date,
        start_time: toHHMM(startMin),
        planned_minutes: length,
        color: item.color ?? null,
        notes: item.notes ?? "",
      });
      setEvents(await getEvents(start, end));
    } else {
      await updateShift(item.id, {
        start_time: toHHMM(startMin),
        end_time: toHHMM(startMin + length),
        planned_minutes: length,
        ...money, // what I made, tips and status, when the pop-up had them
      });
      setShifts(await getShifts(start, end));
    }
  }
  // A new or changed weekly schedule: create its shifts, then show them
  async function refreshScheduledShifts() {
    await fillSchedule(toDateString(new Date())).catch(() => {});
    setShifts(await getShifts(start, end));
  }
  async function handleCreateJobs(job) {
    const saved = await createJob(job);
    const updated = await getJobs();
    setJobs(updated);
    await refreshScheduledShifts();
    return saved;
  }
  async function handleUpdateJobs(id, job){
    await updateJob(id, job);
    const updated = await getJobs();
    setJobs(updated);
    await refreshScheduledShifts();
  }
  async function handleDeleteJobs(id) {
    await deleteJob(id);
    const updated = await getJobs();
    setJobs(updated);
    const updatedShifts = await getShifts(start, end);
    setShifts(updatedShifts);
  }

    return (
    <div className={`app${isMonth ? " app--month" : ""}`}>
      <header className="app-header">
        <div className="header-left">
          <Logo className="app-logo" />
          <div className="title-group">
            <h1 className="app-title">{isMonth ? "Monthly Hustle" : "Weekly Hustle"}</h1>
            <h2 className="week-range-mobile">{isMonth ? monthLabel(monthStart, true) : <WeekRange start={start} end={end} />}</h2>
          </div>
          <nav className="app-tabs" aria-label="Main">
            <button type="button" className={`app-tab${isMonth ? "" : " app-tab-active"}`} aria-current={isMonth ? undefined : "page"} onClick={showWeek}>Week</button>
            <button type="button" className={`app-tab${isMonth ? " app-tab-active" : ""}`} aria-current={isMonth ? "page" : undefined} onClick={showMonth}>Month</button>
          </nav>
        </div>
        <div className="header-right">
          <div className="week-navigation">
            <button className="week-navigation-button" aria-label={`Previous ${view}`} onClick={previous}><ArrowLeft /></button>
            <h2 className="week-range-desktop">{isMonth ? monthLabel(monthStart) : <WeekRange start={start} end={end} />}</h2>
            <button className="week-navigation-button" aria-label={`Next ${view}`} onClick={next}><ArrowRight /></button>
          </div>
          <SettingsMenu email={email} onManageHustles={() => setShowManageHustles(true)} onSignOut={signOut} />
        </div>
      </header>

      {isMonth ? (
        <MonthView
          monthStart={monthStart}
          jobs={jobs}
          refreshKey={shifts}
          sleepPerNight={sleepPerNight}
          onSleepChange={handleSleepChange}
          onOpenWeek={openWeekOf}
        />
      ) : (
        <>
          <WeekBoard
            initialDay={openedDay}
            weekOf={new Date(weekRange.start + "T00:00:00")}
            shifts={shifts}
            events={events}
            jobs={jobs}
            onCreateShift={handleCreateShift}
            onDeleteShift={handleDeleteShift}
            onCreateEvent={handleCreateEvent}
            onDeleteEvent={handleDeleteEvent}
            onCreateJob={handleCreateJobs}
            onEditItem={handleEditItem}
            paydays={summary?.paydays ?? []}
            onSavePayday={handleSavePayday}
            onClearPayday={handleClearPayday}
          />
          <div className="reports">
            <EarningsReport
              summary={summary}
              status={reportStatus}
              onRetry={() => (sampleMode ? window.location.assign(window.location.pathname) : retrySummary())}
              isSample={sampleMode}
            />
            <TimeReport
              hours={hours}
              sleepPerNight={sleepPerNight}
              onSleepChange={handleSleepChange}
              periodStart={start}
              loading={loadedStart !== start}
            />
          </div>
        </>
      )}
      {showManageHustles && (
        <ManageHustlesPortal
          jobs={jobs}
          onCreateJob={handleCreateJobs}
          onUpdateJob={handleUpdateJobs}
          onDeleteJob={handleDeleteJobs}
          onClose={() => setShowManageHustles(false)}
        />
      )}
    </div>
  );
}

export default App;