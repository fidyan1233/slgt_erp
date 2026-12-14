import { useEffect, useState } from 'react';
import { addDays, daysAgo, daysBetween, fmtDate, today } from '../api';

// "Today" / "Yesterday" / "Thu 09/12/2026" / "All dates" jaisa likha hua label
export function describeRange(from, to) {
  if (!from && !to) return 'All dates';
  if (from && from === to) {
    const [y, m, d] = from.split('-').map(Number);
    const weekday = new Date(y, m - 1, d).toLocaleDateString('en-GB', { weekday: 'short' });
    const tag = from === today() ? ' (Today)' : from === daysAgo(1) ? ' (Yesterday)' : '';
    return `Date: ${weekday} ${fmtDate(from)}${tag}`;
  }
  return `${from ? fmtDate(from) : '...'} se ${to ? fmtDate(to) : '...'} tak`;
}

// Date filter: ek date chunein (shuru mein Today), ya Today / Yesterday / All dates, ya range.
// ‹ › buttons (aur keyboard ke ← → keys) se din-ba-din (range ho to poori range) aage peeche.
// onChange({ from, to }) se parent ko khabar milti hai.
export default function DateFilter({ from, to, onChange }) {
  const [range, setRange] = useState(Boolean(from || to) && from !== to);
  const set = (f, t) => onChange({ from: f, to: t });
  const isDay = (d) => from === d && to === d;

  // Arrows tab chalte hain jab dono dates chuni hon
  const canStep = Boolean(from && to && from <= to);
  const span = canStep ? daysBetween(from, to) + 1 : 1; // window mein kitne din
  const canNext = canStep && daysBetween(to, today()) > 0; // Today se aage nahi jate

  const step = (dir) => {
    if (!canStep) return;
    let k = span;
    if (dir > 0) {
      k = Math.min(span, daysBetween(to, today())); // Today par ruk jao
      if (k <= 0) return;
    }
    set(addDays(from, dir * k), addDays(to, dir * k));
  };

  // Keyboard ← →: sirf tab jab aap kisi box mein likh nahi rahe aur koi popup khula nahi
  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      const t = e.target;
      if (t && (['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName) || t.isContentEditable)) return;
      if (document.querySelector('.modal-backdrop')) return;
      e.preventDefault();
      step(e.key === 'ArrowLeft' ? -1 : 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }); // har render par naya step use ho, isliye koi dependency list nahi

  const toggleRange = () => {
    if (range) set(from || today(), from || today()); // wapis ek date par
    setRange(!range);
  };

  const what = range ? 'range' : 'din';

  return (
    <div className="date-filter">
      <button type="button" className="chip arrow" disabled={!canStep} onClick={() => step(-1)}
        title={canStep ? `Pichhla ${what} (← key)` : 'Pehle ek date chunein'} aria-label={`Pichhla ${what}`}>‹</button>
      {range ? (
        <>
          <label className="inline">From <input type="date" value={from} onChange={(e) => set(e.target.value, to)} /></label>
          <label className="inline">To <input type="date" value={to} onChange={(e) => set(from, e.target.value)} /></label>
        </>
      ) : (
        <label className="inline">Date <input type="date" value={from === to ? from : ''} onChange={(e) => set(e.target.value, e.target.value)} /></label>
      )}
      <button type="button" className="chip arrow" disabled={!canNext} onClick={() => step(1)}
        title={canNext ? `Agla ${what} (→ key)` : canStep ? 'Today se aage nahi' : 'Pehle ek date chunein'} aria-label={`Agla ${what}`}>›</button>
      <button type="button" className={'chip' + (isDay(today()) ? ' active' : '')} onClick={() => set(today(), today())}>Today</button>
      <button type="button" className={'chip' + (isDay(daysAgo(1)) ? ' active' : '')} onClick={() => set(daysAgo(1), daysAgo(1))}>Yesterday</button>
      <button type="button" className={'chip' + (!from && !to ? ' active' : '')} onClick={() => set('', '')}>All dates</button>
      <button type="button" className="chip link" onClick={toggleRange}>{range ? 'Ek date' : 'Range'}</button>
    </div>
  );
}
