import { useEffect, useRef, useState } from 'react';
import { useEgide } from './useEgide.js';
import { LEVEL, SENSOR_BY_ID } from './config/sensors.js';
import TopBar from './components/TopBar.jsx';
import AlertBanner from './components/AlertBanner.jsx';
import ArtifactProfile from './components/ArtifactProfile.jsx';
import Stage3D from './components/Stage3D.jsx';
import LiveChart from './components/LiveChart.jsx';
import EventLog from './components/EventLog.jsx';
import ScenarioPanel from './components/ScenarioPanel.jsx';
import VisitorPanel from './components/VisitorPanel.jsx';
import ControlsHelp from './components/ControlsHelp.jsx';
import { useSoundEffects } from './useSoundEffects.js';
import { sfx } from './sound.js';
import './egide.css';

// Drop-in component: <EgideTwin /> anywhere in the team's React site.
// Layout: the 3D gallery fills the screen; everything else is a HUD over it.
// Sensor details live in the 3D labels (hover), the demo cockpit, the chart,
// the journal and the object profile are drawers opened from the top bar.
export default function EgideTwin({ seed = 2046 }) {
  const core = useEgide({ seed });
  const [selected, setSelected] = useState('o2');
  const [simOpen, setSimOpen] = useState(false);
  const [chartOpen, setChartOpen] = useState(false);
  const [side, setSide] = useState(null); // null | 'journal' | 'objet'
  const [helpOpen, setHelpOpen] = useState(true);
  const viewRef = useRef(null); // Stage3D exposes resetView here

  const reading = core.latest();
  const levels = core.levels();
  const conn = core.connectivity();
  const incidents = core.incidents();
  const maxLevel = Math.max(...Object.values(levels));
  const globalState = !conn.online ? 'offline' : maxLevel === LEVEL.CRITICAL ? 'critical' : maxLevel === LEVEL.WARNING ? 'warning' : 'normal';

  const [muted, toggleMute] = useSoundEffects({ reading, globalState, online: conn.online });

  // Drawer toggles with an open/close swoosh.
  const flip = (value, set) => { (value ? sfx.close : sfx.open)(); set(!value); };
  const toggleSide = (name) => { (side === name ? sfx.close : sfx.open)(); setSide(side === name ? null : name); };
  const showChart = (id) => { if (!chartOpen) sfx.open(); setSelected(id); setChartOpen(true); };
  // Every other button gets a soft click.
  const onClickCapture = (e) => {
    const b = e.target.closest?.('button');
    if (b && !b.closest('.eg-top-nav') && !b.classList.contains('eg-3d-label')) sfx.click();
  };

  // Keyboard shortcuts, game style (re-bound each render so they see current state).
  useEffect(() => {
    const onKey = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.target.closest?.('input, select, textarea')) return;
      const k = e.key.toLowerCase();
      if (k === 's') flip(simOpen, setSimOpen);
      else if (k === 'c') flip(chartOpen, setChartOpen);
      else if (k === 'm') toggleMute();
      else if (k === 'j') toggleSide('journal');
      else if (k === 'o') toggleSide('objet');
      else if (k === 'h') flip(helpOpen, setHelpOpen);
      else if (k === 'v') viewRef.current?.();
      else if (k === 'escape') { sfx.close(); setSimOpen(false); setChartOpen(false); setSide(null); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (!reading) return null;

  const actions = [
    { id: 'sim', label: 'Simulation', key: 'S', on: simOpen, onClick: () => flip(simOpen, setSimOpen), accent: true },
    { id: 'chart', label: `Courbes · ${SENSOR_BY_ID[selected].short}`, key: 'C', on: chartOpen, onClick: () => flip(chartOpen, setChartOpen) },
    { id: 'journal', label: 'Journal', key: 'J', on: side === 'journal', onClick: () => toggleSide('journal') },
    { id: 'objet', label: 'Objet', key: 'O', on: side === 'objet', onClick: () => toggleSide('objet') },
    { id: 'sound', label: muted ? '🔇 Son' : '🔊 Son', key: 'M', on: !muted, onClick: toggleMute, title: muted ? 'Activer le son' : 'Couper le son' },
  ];

  return (
    <div className={`egide ${chartOpen ? 'is-chart-open' : ''}`} data-state={globalState} onClickCapture={onClickCapture}>
      <Stage3D
        reading={reading}
        levels={levels}
        online={conn.online}
        selected={selected}
        onSelect={showChart}
        seriesOf={core.series}
        viewRef={viewRef}
      />

      <TopBar reading={reading} conn={conn} globalState={globalState} actions={actions} />

      <div className="eg-hud-alert">
        <AlertBanner incidents={incidents} globalState={globalState} conn={conn} />
      </div>

      <aside className={`eg-drawer eg-drawer-right ${simOpen ? 'is-open' : ''}`} inert={!simOpen} aria-label="Simulation">
        <ScenarioPanel core={core} globalState={globalState} />
        <VisitorPanel reading={reading} levels={levels} onView={() => core.startViewing()} online={conn.online} />
      </aside>

      <aside className={`eg-drawer eg-drawer-left ${side ? 'is-open' : ''}`} inert={!side} aria-label={side === 'objet' ? 'Objet' : 'Journal'}>
        {side === 'objet'
          ? <ArtifactProfile reading={reading} incidents={incidents} events={core.events()} />
          : <EventLog events={core.events()} onClear={() => core.clearHistory()} onExport={() => core.exportHistory()} />}
      </aside>

      <section className={`eg-drawer eg-drawer-bottom ${chartOpen ? 'is-open' : ''}`} inert={!chartOpen} aria-label="Courbes">
        <button type="button" className="eg-drawer-close" onClick={() => { sfx.close(); setChartOpen(false); }} aria-label="Fermer les courbes">✕</button>
        <LiveChart core={core} selected={selected} onSelect={setSelected} />
      </section>

      <ControlsHelp open={helpOpen} onToggle={() => flip(helpOpen, setHelpOpen)} />
    </div>
  );
}
