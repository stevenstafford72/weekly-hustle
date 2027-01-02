import "./PillNav.css";

// A pill of choices with a highlight that slides to the picked one. Each option
// is { key, label, dot }, where `dot` is the class that colors its dot.
export default function PillNav({ label, options, picked, onPick }) {
  const index = options.findIndex((option) => option.key === picked);
  return (
    <div className="pill" role="group" aria-label={label} style={{ "--pill-parts": options.length }}>
      <span className="pill-slider" style={{ transform: `translateX(${index * 100}%)` }} aria-hidden="true" />
      {options.map((option) => (
        <button
          type="button"
          key={option.key}
          className="pill-item"
          aria-pressed={picked === option.key}
          onClick={() => onPick(option.key)}
        >
          <i className={`pill-dot ${option.dot}`} />
          {option.label}
        </button>
      ))}
    </div>
  );
}
