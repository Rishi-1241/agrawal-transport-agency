// Shown instantly when moving between sections, while the next page's data loads (keeps the sidebar and header in place).
export default function Loading() {
  return <div className="mute" style={{ padding: '24px 4px' }} aria-busy="true">Loading…</div>;
}
