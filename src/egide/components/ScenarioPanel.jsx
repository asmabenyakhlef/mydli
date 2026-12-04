import { useState } from 'react';
import { FAULT_OPTIONS } from '../core.js';
import { sfx } from '../sound.js';

const ICONS = { leak: 'O₂', vibration: 'VIB', crowd: 'PAX', temperature: 'T°', light: 'LUX', network: 'NET', schoolTremor: '2×', coolingNetwork: '2×' };
const DETAIL = {
  leak: 'Pression ↓ · O₂ ↑ · purge',
  vibration: 'Pic 900 µm/s · coffre',
  crowd: '28 élèves en 15 s',
  temperature: 'Peltier HS · gaz ↑',
  light: 'Budget 150 lux·h épuisé',
  network: 'Hors ligne 15 s · tampon',
  schoolTremor: 'Foule puis secousse',
  coolingNetwork: 'Froid HS puis réseau',
};

// Demo cockpit: pick a scenario, then fire it. Kept beside the 3D view.
export default function ScenarioPanel({ core, globalState }) {
  const [fault, setFault] = useState('leak');
  const [running, setRunning] = useState(true);
  const toggle = () => {
    if (core.isRunning()) { core.stop(); setRunning(false); } else { core.start(); setRunning(true); }
  };
  return (
    <section className="eg-panel eg-scenarios" aria-labelledby="eg-scen-title">
      <div className="eg-panel-head">
        <h2 id="eg-scen-title" className="eg-h2">Démonstration</h2>
        <span className={`eg-mini-state s-${globalState}`}>{globalState === 'normal' ? 'Prêt' : 'Incident en cours'}</span>
      </div>
      <div className="eg-scen-list" role="radiogroup" aria-label="Scénario de dépassement">
        {FAULT_OPTIONS.map((o) => (
          <button
            key={o.id}
            type="button"
            role="radio"
            aria-checked={fault === o.id}
            className={`eg-scen ${fault === o.id ? 'is-on' : ''}`}
            onClick={() => setFault(o.id)}
          >
            <span className="eg-scen-icon" aria-hidden="true">{ICONS[o.id]}</span>
            <span className="eg-scen-text">
              <span className="eg-scen-name">{o.label.replace(/^Scénario : (.)/, (_, c) => c.toUpperCase())}</span>
              <span className="eg-scen-detail">{DETAIL[o.id]}</span>
            </span>
          </button>
        ))}
      </div>
      <button type="button" className="eg-btn-danger eg-fire" onClick={() => { sfx.fire(); core.simulateExceedance(fault); }}>
        Simuler un dépassement
      </button>
      <div className="eg-scen-row">
        <button type="button" className="eg-btn" onClick={() => core.restoreNormal()} disabled={globalState === 'normal'}>Rétablir la normale</button>
        <button type="button" className="eg-btn-ghost" onClick={() => core.instantReset()} title="Remet immédiatement l’état nominal">Reset instantané</button>
        <button type="button" className="eg-btn-ghost" onClick={toggle} aria-pressed={!running}>{running ? 'Pause' : 'Reprendre'}</button>
      </div>
    </section>
  );
}
