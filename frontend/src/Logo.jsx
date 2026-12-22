import iconOnDark from "./assets/logo-icon-on-dark.svg";
import iconOnLight from "./assets/logo-icon-on-light.svg";
import "./Logo.css";

/*
  The Weekly Hustle calendar icon. Both versions are rendered and CSS shows the
  one for the current theme (data-theme), so it flips with the theme toggle with
  no JavaScript. `alt` is empty when the name is written next to it.
*/
export default function Logo({ className = "", alt = "" }) {
  return (
    <span className={`logo ${className}`.trim()}>
      <img className="logo-img logo-img--on-light" src={iconOnLight} alt={alt} />
      <img className="logo-img logo-img--on-dark" src={iconOnDark} alt={alt} />
    </span>
  );
}
