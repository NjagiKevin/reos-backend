export function LanaiMark() {
  return (
    <svg className="lanai-symbol" viewBox="0 0 64 64" width="42" height="42" aria-hidden="true">
      <rect width="64" height="64" rx="17" fill="#10473c" />
      <circle cx="43" cy="19" r="7.5" fill="#ffcc78" />
      <path d="M9 30 29 11l6 5.6L16 35v13l-7-4z" fill="#d7f4a9" />
      <path d="M21 35 34 22l21 19-6 6-15-14-5 5v8h13l7 7H21z" fill="#fffdf1" />
    </svg>
  );
}
export function LanaiLogo() {
  return (
    <>
      <LanaiMark />
      <strong className="lanai-word">Lanai</strong>
    </>
  );
}
export function WorkspaceSkeleton() {
  return (
    <div className="workspace-skeleton" role="status" aria-label="Loading Lanai">
      <div>
        <LanaiLogo />
      </div>
      <section>
        <div />
        <div />
        <div />
        <div />
        <div />
        <div />
        <div />
      </section>
    </div>
  );
}
