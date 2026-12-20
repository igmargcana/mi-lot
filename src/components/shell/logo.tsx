export function Logo({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 font-bold tracking-tight ${className}`}>
      <svg viewBox="0 0 32 32" className="size-8" aria-hidden>
        <rect width="32" height="32" rx="8" fill="#0b1f3a" />
        <path d="M6 11a2 2 0 0 0 2-2h16a2 2 0 0 0 2 2v10a2 2 0 0 0-2 2H8a2 2 0 0 0-2-2z" fill="#c9a227" />
        <path d="M20 9v14" stroke="#0b1f3a" strokeWidth="1.5" strokeDasharray="2 2" />
        <text x="13" y="19.5" fontSize="8" fontWeight="700" textAnchor="middle" fill="#0b1f3a">07</text>
      </svg>
      <span>
        MI <span className="text-gold">LOT</span>
      </span>
    </span>
  );
}
