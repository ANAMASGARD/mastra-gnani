export function Tara() {
  return (
    <svg
      className="tara"
      viewBox="0 0 460 352"
      fill="none"
      stroke="currentColor"
      strokeWidth="6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <ellipse fill="currentColor" cx="230" cy="316" rx="132" ry="11" stroke="none" />
      <g className="head">
        <path d="M97 173V149a133 116 0 0 1 266 0v34" strokeWidth="32" />
        <path d="M97 173V149a133 116 0 0 1 266 0v34" stroke="#6573ff" strokeWidth="20" />
        <path d="M130 78q75-76 168-24" stroke="#fff9eb" strokeWidth="4" />
        <path d="M230 99V69" />
        <circle cx="230" cy="65" r="13" fill="#ffda42" />
        <rect x="90" y="106" width="292" height="190" rx="65" fill="currentColor" />
        <rect x="83" y="96" width="289" height="190" rx="65" fill="#ff6846" />
        <path d="M113 135q14-23 43-23h53" stroke="#ffd4bb" strokeWidth="7" />
        <rect x="112" y="134" width="233" height="115" rx="54" fill="#fff9eb" />
        <g className="eyes" fill="currentColor" stroke="none">
          <rect x="160" y="163" width="24" height="47" rx="12" />
          <rect x="273" y="163" width="24" height="47" rx="12" />
        </g>
        <path className="smile" d="M210 202q18 25 37 0" strokeWidth="8" />
        <path className="talk" d="M206 202q22 47 44 0z" fill="currentColor" />
        <path d="M147 216h14m134 0h14" stroke="#ff7956" strokeWidth="9" />
        <path d="M212 267h33" />
        {[false, true].map((reverse) => (
          <g key={String(reverse)} transform={reverse ? 'translate(460) scale(-1 1)' : undefined}>
            <rect x="48" y="154" width="54" height="93" rx="24" fill="currentColor" />
            <rect x="44" y="147" width="44" height="91" rx="20" fill="#6677ff" />
            <path d="M58 169v33" stroke="white" strokeWidth="5" />
            <rect x="78" y="138" width="24" height="109" rx="12" fill="#8e9bff" />
            <path d="M12 133l15 9m-19 32 12 1m-2 40 10-7" className="rays" />
          </g>
        ))}
      </g>
    </svg>
  );
}
