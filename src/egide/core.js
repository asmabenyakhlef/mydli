// Wires the modules together. Framework-agnostic: React only subscribes to it.
//
//  Control panel ──injectFault/clearFaults──▶ Engine ──reading──▶ Store
//                                               ▲                  │
//                            automatic actions  │                  ▼
//                     Alert manager ◀──level change── Threshold monitor
//                          │
//                          ▼
//                    Event history (localStorage)
import { createEngine } from './sim/engine.js';
import { createStore } from './data/store.js';
import { createHistory } from './data/history.js';
import { createThresholdMonitor } from './logic/thresholds.js';
import { createAlertManager } from './logic/alerts.js';

export const FAULT_OPTIONS = [
  { id: 'leak', label: 'Micro-fuite du joint (O₂ / pression)' },
  { id: 'vibration', label: 'Secousse sismique (vibration)' },
  { id: 'crowd', label: 'Afflux d’un groupe scolaire (foule)' },
  { id: 'temperature', label: 'Panne du refroidissement (température)' },
  { id: 'light', label: 'Budget lumière dépassé' },
  { id: 'network', label: 'Coupure réseau 15 s (connectivité)' },
  { id: 'schoolTremor', label: 'Scénario : groupe scolaire + secousse' },
  { id: 'coolingNetwork', label: 'Scénario : panne froid + coupure réseau' },
];

export function createEgideCore({ seed = 2046, prefillTicks = 300, persist = true } = {}) {
  const engine = createEngine({ seed });
  const store = createStore(600);
  const history = createHistory({ persist });
  const monitor = createThresholdMonitor();
  const alerts = createAlertManager({ engine, history });

  let subscribers = new Set();
  let version = 0;
  let timer = null;
  let lastOnlineAt = Date.now();
  let offlineSince = null;
  const notify = () => { version += 1; subscribers.forEach((fn) => fn()); };

  function process(reading) {
    store.push(reading);
    const changes = monitor.evaluate(reading);
    changes.forEach((c) => alerts.onChange(c, reading));
    alerts.onReading(reading);
  }

  engine.on((type, payload) => {
    if (type === 'reading') {
      lastOnlineAt = Date.now();
      process(payload);
    } else if (type === 'offlineTick') {
      if (offlineSince === null) {
        offlineSince = payload.t;
        history.add({ kind: 'system', level: 'offline', museumTime: payload.museumTime, text: 'Connexion au hub CHRONOS perdue. Le contrôleur de sécurité local reste actif ; mesures mises en mémoire tampon.' });
      }
    } else if (type === 'online') {
      payload.flushed.forEach(process); // store-and-forward replay, original timestamps
      offlineSince = null;
      history.add({ kind: 'system', level: 'info', museumTime: store.latest()?.museumTime, text: `Connexion rétablie : ${payload.flushed.length} mesures rejouées depuis la mémoire tampon locale.` });
    } else if (type === 'note') {
      history.add({ kind: 'note', level: 'info', museumTime: store.latest()?.museumTime, text: payload.text });
    }
  });

  // Pre-fill history so charts are not empty when the jury arrives.
  const quietHistory = history.add;
  history.add = () => {};
  const t0 = Date.now() - prefillTicks * 1000;
  for (let i = 0; i < prefillTicks; i += 1) engine.tick(t0 + i * 1000);
  history.add = quietHistory;
  if (history.all().length === 0) {
    history.add({ kind: 'system', level: 'info', museumTime: store.latest()?.museumTime, text: 'ÉGIDE CHR-MARS-01 en ligne. Atmosphère nominale, échantillon Jezero-07 en vitrine.' });
  }

  function tickNow() {
    engine.tick(Date.now());
    notify();
  }

  return {
    start() { if (!timer) timer = setInterval(tickNow, 1000); },
    stop() { clearInterval(timer); timer = null; },
    isRunning: () => timer !== null,
    step: tickNow, // advance one tick synchronously (tests, debugging)
    subscribe(fn) { subscribers.add(fn); return () => subscribers.delete(fn); },
    getVersion: () => version,

    simulateExceedance(type = 'leak') {
      const opt = FAULT_OPTIONS.find((o) => o.id === type);
      history.add({ kind: 'demo', level: 'demo', museumTime: store.latest()?.museumTime, text: `Démonstration : « Simuler un dépassement » → ${opt?.label ?? type}.` });
      engine.injectFault(type);
      tickNow(); // react immediately, do not wait for the next second
    },
    restoreNormal() {
      engine.clearFaults();
      history.add({ kind: 'system', level: 'info', museumTime: store.latest()?.museumTime, text: 'Retour à la normale demandé : défauts supprimés, les régulations ramènent les valeurs progressivement.' });
      notify();
    },
    instantReset() {
      engine.hardReset();
      monitor.reset();
      alerts.reset();
      history.add({ kind: 'system', level: 'info', museumTime: store.latest()?.museumTime, text: 'Réinitialisation instantanée : état nominal restauré.' });
      tickNow();
    },
    startViewing() {
      const ok = engine.startViewing();
      history.add({ kind: 'visitor', level: 'info', museumTime: store.latest()?.museumTime, text: ok ? 'Un visiteur s’approche : éclairage d’observation 50 lux, vue microscope ouverte.' : 'Observation indisponible : échantillon protégé ou au repos.' });
      notify();
      return ok;
    },
    clearHistory() { history.clear(); notify(); },
    exportHistory: () => history.exportJson(),

    // read model for the UI
    latest: () => store.latest(),
    series: (id) => store.series(id),
    times: () => store.times(),
    levels: () => monitor.levels(),
    incidents: () => alerts.openIncidents(),
    events: () => history.all(),
    connectivity: () => {
      const r = store.latest();
      const online = engine.state.online;
      return {
        online,
        rssi: r?.device.rssi,
        latencyMs: r?.device.latencyMs,
        ups: r?.device.ups,
        buffered: engine.state.backlog.length,
        lastSeenAgo: Math.round((Date.now() - lastOnlineAt) / 1000),
      };
    },
  };
}
