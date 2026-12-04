// Threshold monitor: turns raw readings into stable alert levels.
// - debounce: a level is raised only after N consecutive samples past it
// - hysteresis: a level clears only once the value is back inside by `hyst`
//   for CLEAR_SAMPLES consecutive samples
// - rate-of-change rule (O2): a fast rise raises a warning before the absolute threshold

import { SENSORS, LEVEL } from '../config/sensors.js';

const CLEAR_SAMPLES = 5;
const RATE_WINDOW = 10;

function past(value, rule, shift = 0) {
  if (!rule) return false;
  if (rule.above !== undefined && value > rule.above - shift) return true;
  if (rule.below !== undefined && value < rule.below + shift) return true;
  return false;
}

export function rawLevel(def, value, shift = 0) {
  if (past(value, def.crit, shift)) return LEVEL.CRITICAL;
  if (past(value, def.warn, shift)) return LEVEL.WARNING;
  return LEVEL.NORMAL;
}

export function createThresholdMonitor(defs = SENSORS) {
  const st = Object.fromEntries(
    defs.map((d) => [d.id, { level: LEVEL.NORMAL, up: 0, down: 0, recent: [], reason: 'threshold' }])
  );

  function evaluate(reading) {
    const changes = [];
    for (const def of defs) {
      const value = reading.values[def.id];
      const s = st[def.id];
      s.recent.push(value);
      if (s.recent.length > RATE_WINDOW + 1) s.recent.shift();

      let raw = rawLevel(def, value);
      let reason = 'threshold';
      if (raw === LEVEL.NORMAL && def.rate && s.recent.length > RATE_WINDOW) {
        const slope = (value - s.recent[0]) / RATE_WINDOW; // per tick = per museum minute
        if (slope > def.rate.perMinute) { raw = LEVEL.WARNING; reason = 'rate'; }
      }

      if (raw > s.level) {
        s.down = 0;
        s.up += 1;
        if (s.up >= (def.debounce ?? 3)) {
          changes.push({ sensorId: def.id, from: s.level, to: raw, value, reason });
          s.level = raw;
          s.reason = reason;
          s.up = 0;
        }
      } else if (raw < s.level) {
        s.up = 0;
        // must be back inside the threshold by the hysteresis margin
        const cleared = s.reason === 'rate' ? raw : rawLevel(def, value, def.hyst ?? 0);
        if (cleared < s.level) {
          s.down += 1;
          if (s.down >= CLEAR_SAMPLES) {
            changes.push({ sensorId: def.id, from: s.level, to: cleared, value, reason: 'recovered' });
            s.level = cleared;
            s.down = 0;
          }
        } else {
          s.down = 0;
        }
      } else {
        s.up = 0;
        s.down = 0;
      }
    }
    return changes;
  }

  return {
    evaluate,
    levels: () => Object.fromEntries(defs.map((d) => [d.id, st[d.id].level])),
    reset() {
      for (const d of defs) Object.assign(st[d.id], { level: LEVEL.NORMAL, up: 0, down: 0, recent: [], reason: 'threshold' });
    },
  };
}
