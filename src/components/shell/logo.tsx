/** The hypocentre mark: the ground surface, the epicentre above, and the hypocentre radiating below. */
export function Logo({ size = 26 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
      <path d="M3 11h26" stroke="#9eabbd" strokeWidth="1.2" />
      <path d="M16 7.5v3.5" stroke="#00d9ff" strokeWidth="1.2" />
      <circle cx="16" cy="21" r="2.4" fill="#ff6b35" />
      <circle cx="16" cy="21" r="5.6" stroke="#ff6b35" strokeOpacity="0.55" strokeWidth="1" />
      <circle cx="16" cy="21" r="9" stroke="#ff6b35" strokeOpacity="0.22" strokeWidth="1" />
    </svg>
  );
}
