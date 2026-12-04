import { useState } from 'react';

const FILTERS = [
  { id: 'all', label: 'Tout' },
  { id: 'incidents', label: 'Incidents' },
  { id: 'actions', label: 'Actions auto' },
  { id: 'system', label: 'Système' },
];
const match = (f, e) =>
  f === 'all' ||
  (f === 'incidents' && e.kind.startsWith('incident')) ||
  (f === 'actions' && e.kind === 'action') ||
  (f === 'system' && ['system', 'note', 'demo', 'visitor'].includes(e.kind));

const TAG = { critical: 'Critique', warning: 'Vigilance', resolved: 'Résolu', info: 'Info', demo: 'Démo', offline: 'Hors ligne' };

export default function EventLog({ events, onClear, onExport }) {
  const [filter, setFilter] = useState('all');
  const list = events.filter((e) => match(filter, e)).slice(0, 60);

  const download = () => {
    const blob = new Blob([onExport()], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'egide-journal.json';
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <section className="eg-panel eg-log" aria-labelledby="eg-log-title">
      <div className="eg-panel-head">
        <h2 id="eg-log-title" className="eg-h2">Journal de bord</h2>
        <div className="eg-log-tools">
          <div className="eg-seg" role="group" aria-label="Filtrer le journal">
            {FILTERS.map((f) => (
              <button key={f.id} type="button" className={filter === f.id ? 'is-on' : ''} aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}>{f.label}</button>
            ))}
          </div>
          <button type="button" className="eg-btn-ghost" onClick={download}>Exporter JSON</button>
          <button type="button" className="eg-btn-ghost" onClick={onClear}>Vider</button>
        </div>
      </div>
      <ol className="eg-events">
        {list.length === 0 && <li className="eg-muted">Aucun événement.</li>}
        {list.map((e) => (
          <li key={e.seq} className={`eg-event l-${e.level}`}>
            <span className="eg-event-time">{e.museumTime ?? '—'}</span>
            <span className={`eg-tag l-${e.level}`}>{e.kind === 'action' ? 'Action' : TAG[e.level] ?? e.level}</span>
            <span className="eg-event-text">{e.text}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
