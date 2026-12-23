// Small ink marks that sit inside the Hand-made / Machine-made stamps.
// Always decorative: the stamp's words carry the meaning.

export function HandMark() {
  return (
    <svg width="13" height="13" viewBox="0 0 96 96" aria-hidden="true" fill="currentColor">
      <rect x="25" y="20" width="12" height="40" rx="6" />
      <rect x="39" y="8" width="12" height="50" rx="6" />
      <rect x="53" y="11" width="12" height="48" rx="6" />
      <rect x="67" y="22" width="12" height="38" rx="6" />
      <rect x="25" y="46" width="54" height="44" rx="16" />
      <rect x="4" y="48" width="34" height="13" rx="6.5" transform="rotate(38 21 54)" />
    </svg>
  );
}

export function MachineMark() {
  return (
    <svg width="13" height="13" viewBox="0 0 96 96" aria-hidden="true" fill="currentColor">
      <path
        fillRule="evenodd"
        d="M16 32h64a6 6 0 0 1 6 6v42a6 6 0 0 1-6 6H16a6 6 0 0 1-6-6V38a6 6 0 0 1 6-6Zm18 18a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm28 0a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z"
      />
      <rect x="43" y="14" width="10" height="20" />
      <circle cx="48" cy="12" r="9" />
    </svg>
  );
}
