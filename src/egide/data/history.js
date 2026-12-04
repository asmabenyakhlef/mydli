// Event history persisted in localStorage (last 200 events).
// Every storage access is guarded: private windows or blocked storage must not break the demo.
const KEY = 'egide.events.v1';
const MAX = 200;

function load() {
  try {
    const raw = window.localStorage.getItem(KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function createHistory({ persist = true } = {}) {
  let events = persist && typeof window !== 'undefined' ? load() : [];
  let seq = events.reduce((m, e) => Math.max(m, e.seq ?? 0), 0);
  const save = () => {
    if (!persist) return;
    try { window.localStorage.setItem(KEY, JSON.stringify(events)); } catch { /* storage unavailable */ }
  };

  return {
    add(event) {
      seq += 1;
      events = [{ seq, at: Date.now(), ...event }, ...events].slice(0, MAX);
      save();
    },
    all: () => events,
    clear() { events = []; save(); },
    nextIncidentNumber() {
      return events.reduce((m, e) => {
        const n = e.incidentId ? Number(e.incidentId.slice(4)) : 0;
        return Math.max(m, n);
      }, 0);
    },
    exportJson: () => JSON.stringify(events, null, 2),
  };
}
