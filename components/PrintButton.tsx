'use client';
export default function PrintButton() {
  return <div className="no-print row" style={{ marginBottom: 12 }}>
    <button className="btn" onClick={() => window.print()}>Print / Save as PDF</button>
    <span className="mute">In the print dialog choose “Save as PDF” as the destination.</span></div>;
}
