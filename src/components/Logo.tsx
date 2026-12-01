export function Logo({ size = 40, className }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="mm-logo-gradient" x1="10" y1="8" x2="54" y2="58" gradientUnits="userSpaceOnUse">
          <stop stopColor="#77E6D1" />
          <stop offset="0.55" stopColor="#C9B8FF" />
          <stop offset="1" stopColor="#FF9D8A" />
        </linearGradient>
        <radialGradient id="mm-logo-glow" cx="0.35" cy="0.28" r="0.8">
          <stop stopColor="#FFFFFF" stopOpacity="0.2" />
          <stop offset="1" stopColor="#FFFFFF" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="64" height="64" rx="18" fill="#070B14" />
      <circle cx="32" cy="31" r="20" stroke="url(#mm-logo-gradient)" strokeWidth="1.2" opacity="0.55" />
      <circle cx="32" cy="31" r="14" fill="url(#mm-logo-gradient)" opacity="0.13" />
      <path
        d="M32 17.5c6.4 0 11.5 5 11.5 11.3 0 7.7-11.5 17-11.5 17s-11.5-9.3-11.5-17C20.5 22.5 25.6 17.5 32 17.5Z"
        fill="url(#mm-logo-gradient)"
      />
      <path
        d="M32 17.5c6.4 0 11.5 5 11.5 11.3 0 7.7-11.5 17-11.5 17s-11.5-9.3-11.5-17C20.5 22.5 25.6 17.5 32 17.5Z"
        fill="url(#mm-logo-glow)"
      />
      <circle cx="32" cy="29" r="4.4" fill="#070B14" opacity="0.78" />
      <circle cx="30.6" cy="27.6" r="1.25" fill="#F7F0E4" opacity="0.85" />
    </svg>
  )
}

export function Wordmark({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <Logo size={compact ? 30 : 34} />
      <div className="leading-none">
        <div className="display text-[17px] tracking-[-0.03em] text-cream">MemoryMirror</div>
        {!compact && <div className="mt-1 text-[9px] font-medium uppercase tracking-[0.2em] text-muted">a memory companion</div>}
      </div>
    </div>
  )
}
