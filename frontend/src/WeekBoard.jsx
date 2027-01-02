
import { useState } from "react";
import "./WeekBoard.css";
import CardPanel from "./CardPanel";
import DayAdd from "./DayAdd";
import PaydayPanel from "./PaydayPanel";
import { chipText, paydayKey } from "./paydayView";
import UndoToast from "./UndoToast";
import { cardKind, hustleCardVars } from "./hustleColor";
import { DAY_NAMES, getWeekStart, toDateString } from "./week";
import { dayItems, eventCardVars } from "./events";
import { shortRange } from "./timeLabel";
import { formatLength } from "./timePicker";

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

export default function WeekBoard({
  shifts = [],
  events = [],
  jobs = [],
  paydays = [], // from GET /weekly-summary: this week's paydays, with the check worked out
  weekOf = new Date(),
  today = new Date(), // a prop so tests can pick the day
  onCreateShift,
  onDeleteShift,
  onCreateEvent,
  onDeleteEvent,
  onCreateJob,
  onEditItem, // (kind, item, startMin, length, money) => promise
  onSavePayday, // (payday, { take_home, gross? }) => promise
  onClearPayday, // (payday) => promise
  initialDay = null, // phone: the day to open on, when the week has it
}) {
  // One pop-up open at a time: the date of the lane it is open in
  const [openDay, setOpenDay] = useState(null);
  // ...or the card whose pop-up is open ("shift-12" / "event-3"); never both
  const [openCard, setOpenCard] = useState(null);
  const [toast, setToast] = useState(null); // { id, message, kind: "shift" | "event", itemId }
  // Phone: the day shown under the week strip (the other six lanes are hidden)
  const [pickedDay, setPickedDay] = useState(initialDay);

  const monday = getWeekStart(weekOf);
  const todayStr = toDateString(today);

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
      paydays: paydays.filter((p) => p.date === dateStr),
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



  // The shown day is the one tapped, else today, else Monday (a week that is not this one)
  const inWeek = (dateStr) => days.some((d) => d.dateStr === dateStr);
  const shownDay = inWeek(pickedDay) ? pickedDay : inWeek(todayStr) ? todayStr : days[0].dateStr;

  return (
    <>
      {/* Phone only (hidden by CSS above 600px): the week as seven buttons, up to
          three dots each - the job's color, amber for an event */}
      <div className="day-strip" role="group" aria-label="Pick a day">
        {days.map((day) => (
          <button
            type="button"
            key={day.dateStr}
            aria-pressed={day.dateStr === shownDay}
            className={`strip-day${day.dateStr === todayStr ? " is-today" : ""}`}
            aria-label={`${day.label} ${day.date.getDate()}, ${day.items.length} planned`}
            onClick={() => {
              setPickedDay(day.dateStr);
              setOpenDay(null);
              setOpenCard(null);
            }}
          >
            <span className="strip-name">{day.name}</span>
            <span className="strip-date">{day.date.getDate()}</span>
            <span className="strip-dots">
              {day.paydays.length > 0 && <i className="strip-dot strip-dot--payday" />}
              {day.items.slice(0, day.paydays.length > 0 ? 2 : 3).map(({ kind, item }) => {
                const look = kind === "event" ? "event" : cardKind(item);
                return (
                  <i
                    key={`${kind}-${item.id}`}
                    className={`strip-dot${look === "plain" ? "" : ` strip-dot--${look}`}`}
                    style={look === "hustle" ? hustleCardVars(item.job_color) : undefined}
                  />
                );
              })}
            </span>
          </button>
        ))}
      </div>

      <div className="board">

        {days.map((weekOf, index) => {
          const planned = weekOf.items.reduce((sum, { item }) => sum + Number(item.planned_minutes || 0), 0);
          return (
          <div
            className={[
              "column",
              weekOf.dateStr === todayStr && "today",
              weekOf.dateStr === shownDay && "is-shown", // phone: the only lane visible
              // an open pop-up rises above the lanes next to it
              (openDay === weekOf.dateStr ||
                weekOf.items.some(({ kind, item }) => openCard === `${kind}-${item.id}`) ||
                weekOf.paydays.some((p) => openCard === paydayKey(p))) && "is-open",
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

            <div className="day-heading">
              <span>{weekOf.dateStr === todayStr ? `Today, ${weekOf.label}` : weekOf.label}</span>
              <span className="day-busy">{planned ? `${formatLength(planned)} planned` : "Nothing planned"}</span>
            </div>

            <div className="cards">
              {weekOf.paydays.map((p) => (
                <div className="card-wrap" key={paydayKey(p)}>
                  <button
                    type="button"
                    className={`payday-chip${p.received ? " is-received" : ""}`}
                    aria-label={`Payday, ${chipText(p)}. Change`}
                    aria-expanded={openCard === paydayKey(p)}
                    onClick={() => {
                      setOpenDay(null);
                      setOpenCard((current) => (current === paydayKey(p) ? null : paydayKey(p)));
                    }}
                  >
                    <span className="payday-chip-label">Payday</span>
                    <span className="payday-chip-text">{chipText(p)}</span>
                  </button>
                  {openCard === paydayKey(p) && (
                    <PaydayPanel
                      payday={p}
                      onClose={() => setOpenCard(null)}
                      onSave={async (body) => {
                        await onSavePayday(p, body);
                        setOpenCard(null);
                      }}
                      onClear={async () => {
                        await onClearPayday(p);
                        setOpenCard(null);
                      }}
                    />
                  )}
                </div>
              ))}
              {weekOf.items.map(({ kind, item }) => {
                const key = `${kind}-${item.id}`;
                const isEvent = kind === "event";
                const name = isEvent ? item.title : item.job_name ?? "Unknown";
                const label = shortRange(item.start_time, item.planned_minutes);
                const look = isEvent ? "event" : cardKind(item);
                const style = isEvent ? eventCardVars(item.color) : look === "hustle" ? hustleCardVars(item.job_color) : undefined;

                return (
                  <div className="card-wrap" key={key}>
                    <button
                      type="button"
                      className={`card card--${look}`}
                      style={style}
                      title={name}
                      aria-label={`${name}, ${label}. Change or remove`}
                      aria-expanded={openCard === key}
                      onClick={() => {
                        setOpenDay(null);
                        setOpenCard((current) => (current === key ? null : key));
                      }}
                    >
                      <TimeText label={label} />
                      <span className="card-job">{name}</span>
                    </button>
                    {openCard === key && (
                      <CardPanel
                        title={name}
                        item={item}
                        onClose={() => setOpenCard(null)}
                        onRemove={async () => {
                          await (isEvent ? onDeleteEvent : onDeleteShift)(item.id);
                          setOpenCard(null);
                        }}
                        onSave={async (startMin, length, money) => {
                          await onEditItem(kind, item, startMin, length, money);
                          setOpenCard(null);
                        }}
                      />
                    )}
                  </div>
                );
              })}
            </div>

            <DayAdd
              dateStr={weekOf.dateStr}
              dayLabel={weekOf.label}
              jobs={jobs}
              open={openDay === weekOf.dateStr}
              onOpen={() => {
                setOpenCard(null);
                setOpenDay(weekOf.dateStr);
              }}
              onClose={() => setOpenDay(null)}
              onCreateShift={onCreateShift}
              onCreateJob={onCreateJob}
              onCreateEvent={onCreateEvent}
              onAdded={({ message, kind, id }) => setToast({ id: Date.now(), message, kind, itemId: id })}
            />

          </div>
          );
        })}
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


