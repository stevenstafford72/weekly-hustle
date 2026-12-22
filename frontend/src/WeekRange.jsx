const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// "2026-12-21", "2026-12-27" -> "Dec 21 – 27, 2026". The year sits in a
// .wr-year span so iPad and phone can hide it (App.css). The start year only
// shows when the week crosses New Year, and the month is only repeated when the
// week crosses into a new one.
export default function WeekRange({ start, end }) {
  const [startYear, startMonth, startDay] = start.split("-").map(Number);
  const [endYear, endMonth, endDay] = end.split("-").map(Number);

  return (
    <>
      {MONTHS[startMonth - 1]} {startDay}
      {startYear !== endYear && <span className="wr-year">, {startYear}</span>}
      {" – "}
      {startMonth !== endMonth && `${MONTHS[endMonth - 1]} `}
      {endDay}
      <span className="wr-year">, {endYear}</span>
    </>
  );
}
