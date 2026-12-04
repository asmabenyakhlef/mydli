import { DEVICE } from '../config/sensors.js';

const STATE_WORD = { normal: 'NOMINAL', warning: 'VIGILANCE', critical: 'CRITIQUE', offline: 'HORS LIGNE' };
const STATE_ICON = { normal: '✓', warning: '⚠', critical: '✕', offline: '⦸' };

export default function TopBar({ reading, conn, globalState, actions = [] }) {
  return (
    <header className="eg-top">
      <div className="eg-brand">
        <svg className="eg-logo" viewBox="0 0 40 40" aria-hidden="true">
          <circle cx="20" cy="20" r="17" fill="none" stroke="currentColor" strokeWidth="2" />
          <path d="M20 7 L31 26 H9 Z" fill="none" stroke="var(--eg-ochre)" strokeWidth="2.2" strokeLinejoin="round" />
          <circle cx="20" cy="20" r="3.2" fill="var(--eg-ochre)" />
        </svg>
        <div>
          <h1 className="eg-title">{DEVICE.name} <span className="eg-id">{DEVICE.id}</span></h1>
          <p className="eg-sub">{DEVICE.subtitle}</p>
        </div>
      </div>

      <nav className="eg-top-nav" aria-label="Panneaux">
        {actions.map((a) => (
          <button
            key={a.id}
            type="button"
            className={`eg-nav-btn ${a.accent ? 'is-accent' : ''} ${a.on ? 'is-on' : ''}`}
            onClick={a.onClick}
            aria-pressed={a.on}
            title={a.title}
          >
            {a.label} <kbd className="eg-key-cap">{a.key}</kbd>
          </button>
        ))}
      </nav>

      <div className="eg-top-meta">
        <div className={`eg-pill ${conn.online ? 'is-online' : 'is-offline'}`} role="status">
          <span className="eg-dot" aria-hidden="true" />
          {conn.online ? (
            <span title={`dernière donnée il y a ${conn.lastSeenAgo} s`}>En ligne · {conn.rssi} dBm · {conn.latencyMs} ms</span>
          ) : (
            <span>Hors ligne {conn.lastSeenAgo} s · {conn.buffered} en tampon</span>
          )}
        </div>
        <div className="eg-clock" title="Heure muséale simulée (1 s réelle = 1 min muséale)">
          <span className="eg-muted">Jour {reading.day} · Musée</span> <strong>{reading.museumTime}</strong>
        </div>
        <div className={`eg-badge s-${globalState}`}>
          <span aria-hidden="true">{STATE_ICON[globalState]}</span> {STATE_WORD[globalState]}
        </div>
      </div>
    </header>
  );
}
