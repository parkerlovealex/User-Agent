export function Brand() {
  return (
    <span className="brand">
      <span className="brand-mark">
        <svg viewBox="0 0 40 40" width="24" height="24" aria-hidden="true">
          <path
            d="M20 7V33M7 20H33"
            fill="none"
            stroke="currentColor"
            strokeLinecap="round"
            strokeWidth="2.4"
          />
          <g fill="currentColor">
            <circle cx="20" cy="20" r="4.5" />
            <circle cx="20" cy="7" r="2.5" />
            <circle cx="33" cy="20" r="2.5" />
            <circle cx="20" cy="33" r="2.5" />
            <circle cx="7" cy="20" r="2.5" />
          </g>
        </svg>
      </span>
      Smartlink
    </span>
  );
}
