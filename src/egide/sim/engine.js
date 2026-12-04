// ÉGIDE simulation engine.
//
// The engine owns a HIDDEN PHYSICAL STATE (leak rate, cooling power, crowd,
// ground motion...). Every sensor reading is computed from that state, so
// correlations emerge naturally. Faults and automatic actions only ever change
// the hidden state — never a displayed value directly.
//
// Time model: 1 tick = 1 real second = 1 museum minute.
// A museum day (09:00–19:00, 600 min) therefore lasts 10 real minutes.

import { createRng, ou, lag } from './rng.js';

const DAY_MINUTES = 600; // 09:00 → 19:00
const O2_AIR_PPM = 209000;
const PRESSURE_SETPOINT = 250; // Pa above hall pressure
const GAS_LAW_PA_PER_K = 340; // ≈ 101 325 Pa / 298 K
const TEMP_SETPOINT = 4.0;

const bell = (t, centre, width) => Math.exp(-((t - centre) ** 2) / (2 * width ** 2));

export function createEngine({ seed = 2046, startMinute = 0 } = {}) {
  const rng = createRng(seed);
  let listeners = [];
  let pendingTimers = []; // scripted scenario steps: { atTick, fn }

  const freshState = () => ({
    tick: 0,
    minute: startMinute, // minutes since 09:00
    day: 1,
    // crowd
    visitors: [], // departure ticks of each visitor in the zone
    groupArrivals: 0, // visitors of a group still to arrive
    // thermal
    hallTemp: 21.0,
    chamberTemp: TEMP_SETPOINT,
    peltierOk: true,
    backupCooling: false,
    backupCoolingAt: null,
    // atmosphere
    pressure: PRESSURE_SETPOINT,
    leakRate: 0,
    regulatorBoost: false,
    purge: false,
    backupSealAt: null,
    o2: 9.5,
    frost: -48,
    n2: 142,
    cylinderSwapAt: null,
    // mechanics
    footsteps: 0,
    tremor: 0,
    cart: 0,
    isolationBoost: false,
    // light
    viewingUntil: -1,
    lux: 0,
    lightDose: 0,
    shortSessions: false,
    // safety outputs
    drawerRetracted: false,
    hologram: false,
    zoneClosed: false,
    // device / network
    online: true,
    offlineUntil: -1,
    backlog: [],
    rssi: -58,
    latency: 40,
    ups: 100,
    // noise states
    n: { o2: 9.5, hall: 0 },
  });

  let s = freshState();

  const emit = (type, payload) => listeners.forEach((l) => l(type, payload));

  function arrivalRate() {
    if (s.zoneClosed) return 0;
    const t = s.minute;
    // Opening-hours curve: morning school visits ~10:30, afternoon peak ~15:00.
    const open = t < 5 || t > DAY_MINUTES - 10 ? 0.2 : 1;
    return open * (0.03 + 0.08 * bell(t, 90, 40) + 0.11 * bell(t, 360, 70));
  }

  function stepCrowd() {
    // departures
    s.visitors = s.visitors.filter((leave) => leave > s.tick);
    // spontaneous arrivals (Poisson)
    const arrivals = rng.poisson(arrivalRate());
    for (let i = 0; i < arrivals; i += 1) s.visitors.push(s.tick + Math.round(rng.range(30, 120)));
    // scripted group arrivals: ~2 people per second
    if (s.groupArrivals > 0 && !s.zoneClosed) {
      const n = Math.min(s.groupArrivals, 2 + (rng.next() < 0.4 ? 1 : 0));
      for (let i = 0; i < n; i += 1) s.visitors.push(s.tick + Math.round(rng.range(70, 110)));
      s.groupArrivals -= n;
    }
    if (s.zoneClosed) {
      // ask visitors to step back: they leave progressively
      if (s.visitors.length > 0 && rng.next() < 0.6) s.visitors.shift();
    }
  }

  function stepThermal() {
    const crowd = s.visitors.length;
    // Hall: daily HVAC cycle + body heat
    const daily = 0.9 * Math.sin((2 * Math.PI * (s.minute - 150)) / DAY_MINUTES);
    s.n.hall = ou(s.n.hall, 0, 0.05, 0.03, rng);
    const hallGoal = 21 + daily + 0.06 * Math.max(0, crowd - 6) + s.n.hall;
    s.hallTemp = lag(s.hallTemp, hallGoal, 120);

    // Chamber: Peltier controller (small ripple) + 2 % coupling through the glass.
    let goal;
    let tau;
    if (s.peltierOk) {
      goal = TEMP_SETPOINT + 0.02 * (s.hallTemp - 21) + 0.06 * Math.sin((2 * Math.PI * s.tick) / 180);
      tau = 60;
    } else if (s.backupCooling && s.tick >= s.backupCoolingAt) {
      goal = 4.6; // backup module is weaker
      tau = 90;
    } else {
      goal = 14 + 0.3 * (s.hallTemp - 21); // drifts towards the hall
      tau = 40;
    }
    s.prevChamberTemp = s.chamberTemp;
    s.chamberTemp = lag(s.chamberTemp, goal, tau);
  }

  function stepAtmosphere() {
    // Backup inflatable seal engages 5 s after a purge starts.
    if (s.backupSealAt !== null && s.tick >= s.backupSealAt && s.leakRate > 0.1) {
      s.leakRate *= 0.2;
      s.backupSealAt = null;
      emit('note', { text: 'Joint gonflable de secours engagé : fuite réduite de 80 %. Maintenance requise.' });
    }

    // Regulator: injects N2 quickly when under the set point, bleeds slowly when above.
    const below = s.pressure < PRESSURE_SETPOINT;
    const regulatorRate = below ? (s.purge ? 1 / 3 : s.regulatorBoost ? 1 / 4 : 1 / 5) : 1 / 30;
    // Gas law: a sealed volume gains ~340 Pa per kelvin.
    const gasLaw = GAS_LAW_PA_PER_K * (s.chamberTemp - s.prevChamberTemp);
    s.pressure += (PRESSURE_SETPOINT - s.pressure) * regulatorRate - s.leakRate * s.pressure + gasLaw;
    // Mechanical relief valve opens above 330 Pa.
    if (s.pressure > 330) s.pressure -= (s.pressure - 330) * 0.6;
    s.pressure = Math.max(0, s.pressure);

    // Oxygen ingress once overpressure no longer pushes air out.
    const ingressFactor = Math.max(0, 1 - s.pressure / 120);
    const ingress = s.leakRate * ingressFactor * (O2_AIR_PPM - s.o2) * 0.0021;
    // Baseline O2 wanders slowly around 9.5 ppm (sensor drift + outgassing).
    s.n.o2 = ou(s.n.o2, 9.5, 0.01, 0.08, rng);
    const purgeOut = s.purge ? 0.08 * (s.o2 - 3) : 0.03 * (s.o2 - s.n.o2);
    s.o2 = Math.max(0.5, s.o2 + ingress - purgeOut);

    // Leaking hall air brings moisture: frost point follows O2 with a lag.
    const frostGoal = -48 + 30 * (1 - Math.exp(-s.o2 / 300));
    s.frost = lag(s.frost, frostGoal, 20);

    // Nitrogen consumption.
    const use = 0.004 + (s.purge ? 0.4 : 0) + (s.regulatorBoost ? 0.05 : 0) + s.leakRate * 0.3;
    s.n2 = Math.max(0, s.n2 - use);
    if (s.cylinderSwapAt !== null && s.tick >= s.cylinderSwapAt) {
      s.n2 = 198;
      s.cylinderSwapAt = null;
      emit('note', { text: 'Bouteille d’azote de secours raccordée (198 bar).' });
    }
  }

  function stepMechanics() {
    const crowd = s.visitors.length;
    s.footsteps = ou(s.footsteps, 0, 0.35, 2.2 * Math.sqrt(crowd + 1), rng);
    // Occasional abnormal-but-harmless event: maintenance cart passing.
    if (s.cart < 1 && rng.next() < 1 / 240) {
      s.cart = rng.range(70, 110);
      emit('note', { text: 'Passage d’un chariot de maintenance détecté (pic de vibration bref).' });
    }
    s.cart *= 0.7;
    s.tremor *= 0.86;
  }

  function vibration() {
    const crowd = s.visitors.length;
    const iso = s.isolationBoost ? 0.6 : 1;
    const hvacHum = 3 * Math.sin((2 * Math.PI * s.tick) / 300);
    return Math.max(5, 15 + iso * (4.5 * crowd + Math.abs(s.footsteps)) + hvacHum + s.cart + s.tremor);
  }

  function stepLight() {
    const crowd = s.visitors.length;
    const blocked = s.hologram || s.drawerRetracted;
    // Viewing sessions start when someone steps up to the window.
    const sessionLen = s.shortSessions ? 10 : 20;
    if (!blocked && s.tick >= s.viewingUntil && rng.next() < 0.0025 * crowd) {
      s.viewingUntil = s.tick + sessionLen;
    }
    const on = !blocked && s.tick < s.viewingUntil;
    s.lux = lag(s.lux, on ? 50 : 0, 1.5);
    s.lightDose += s.lux / 60; // 1 tick = 1 museum minute
  }

  function stepDevice() {
    s.rssi = ou(s.rssi, -58, 0.1, 0.8, rng);
    s.latency = Math.max(8, ou(s.latency, 40, 0.2, 4, rng));
    if (!s.online && s.tick >= s.offlineUntil) {
      s.online = true;
      const flushed = s.backlog;
      s.backlog = [];
      emit('online', { flushed });
    }
  }

  function measure() {
    const m = (v, sd) => v + sd * rng.gaussian();
    return {
      o2: Math.max(0, m(s.o2, 0.15)),
      pressure: Math.max(0, m(s.pressure, 1.5)),
      temp: m(s.chamberTemp, 0.01),
      frost: m(s.frost, 0.15),
      vibration: Math.max(0, m(vibration(), 2)),
      visitors: s.visitors.length,
      lightDose: s.lightDose,
      n2: m(s.n2, 0.05),
    };
  }

  function museumClock() {
    const total = 9 * 60 + s.minute;
    const hh = String(Math.floor(total / 60)).padStart(2, '0');
    const mm = String(Math.floor(total % 60)).padStart(2, '0');
    return `${hh}:${mm}`;
  }

  function snapshotFlags() {
    return {
      drawerRetracted: s.drawerRetracted,
      hologram: s.hologram,
      zoneClosed: s.zoneClosed,
      purge: s.purge,
      regulatorBoost: s.regulatorBoost,
      isolationBoost: s.isolationBoost,
      backupCooling: s.backupCooling,
      peltierOk: s.peltierOk,
      leak: s.leakRate > 0,
      viewing: s.lux > 5,
      lux: s.lux,
      hallTemp: s.hallTemp,
      shortSessions: s.shortSessions,
    };
  }

  function tick(now = Date.now()) {
    s.tick += 1;
    s.minute += 1;
    if (s.minute >= DAY_MINUTES) {
      s.minute = 0;
      s.day += 1;
      s.lightDose = 0;
      s.hologram = false;
      emit('note', { text: `Nouvelle journée muséale (jour ${s.day}) : budget lumière remis à zéro.` });
    }

    // scripted scenario steps
    const due = pendingTimers.filter((p) => p.atTick <= s.tick);
    pendingTimers = pendingTimers.filter((p) => p.atTick > s.tick);
    due.forEach((p) => p.fn());

    stepCrowd();
    stepThermal();
    stepAtmosphere();
    stepMechanics();
    stepLight();
    stepDevice();

    const reading = {
      t: now,
      tick: s.tick,
      museumTime: museumClock(),
      day: s.day,
      values: measure(),
      device: {
        online: s.online,
        rssi: Math.round(s.rssi),
        latencyMs: Math.round(s.latency),
        ups: s.ups,
        buffered: s.backlog.length,
      },
      flags: snapshotFlags(),
    };

    if (s.online) {
      emit('reading', reading);
    } else {
      // Store-and-forward: the device keeps measuring and buffers locally.
      s.backlog.push(reading);
      emit('offlineTick', reading);
    }
    return reading;
  }

  // ---------------------------------------------------------------- faults
  const after = (ticks, fn) => pendingTimers.push({ atTick: s.tick + ticks, fn });

  const FAULTS = {
    leak: () => { s.leakRate = 0.45; },
    vibration: () => { s.tremor = 900; },
    crowd: () => { s.groupArrivals = 28; },
    temperature: () => { s.peltierOk = false; },
    light: () => { s.lightDose = Math.max(s.lightDose, 152); },
    network: () => { s.online = false; s.offlineUntil = s.tick + 15; },
    // multi-step scenarios
    schoolTremor: () => { s.groupArrivals = 28; after(25, () => { s.tremor = 900; }); },
    coolingNetwork: () => { s.peltierOk = false; after(30, () => { s.online = false; s.offlineUntil = s.tick + 15; }); },
  };

  function injectFault(type) {
    const f = FAULTS[type];
    if (!f) throw new Error(`Unknown fault: ${type}`);
    f();
  }

  function clearFaults() {
    pendingTimers = [];
    s.leakRate = 0;
    s.backupSealAt = null;
    s.tremor = 0;
    s.groupArrivals = 0;
    s.peltierOk = true;
    s.backupCooling = false;
    s.backupCoolingAt = null;
    s.lightDose = Math.min(s.lightDose, 60);
    s.hologram = false;
    s.shortSessions = false;
    s.zoneClosed = false;
    // Visitors who were asked to leave do not all come back at once.
    s.visitors = s.visitors.slice(0, 8);
    if (!s.online) { s.offlineUntil = s.tick; }
    // Purge, regulator and isolation stay on until values recover (alerts release them).
  }

  // Instant reset: safety net for the live demo.
  function hardReset() {
    const keepTick = s.tick;
    const keepMinute = s.minute;
    const keepDay = s.day;
    pendingTimers = [];
    s = freshState();
    s.tick = keepTick;
    s.minute = keepMinute;
    s.day = keepDay;
  }

  // ---------------------------------------------------------------- actions
  const ACTIONS = {
    regulatorBoost: () => { s.regulatorBoost = true; },
    purge: () => { s.purge = true; s.regulatorBoost = true; if (s.leakRate > 0.1) s.backupSealAt = s.tick + 7; },
    retractDrawer: () => { s.drawerRetracted = true; },
    releaseDrawer: () => { s.drawerRetracted = false; },
    isolationBoost: () => { s.isolationBoost = true; },
    closeZone: () => { s.zoneClosed = true; s.groupArrivals = 0; s.hologram = true; },
    reopenZone: () => { s.zoneClosed = false; if (s.lightDose < 150) s.hologram = false; },
    backupCooling: () => { if (!s.peltierOk && !s.backupCooling) { s.backupCooling = true; s.backupCoolingAt = s.tick + 20; } },
    shortSessions: () => { s.shortSessions = true; },
    hologram: () => { s.hologram = true; s.viewingUntil = -1; },
    swapCylinder: () => { if (s.cylinderSwapAt === null) s.cylinderSwapAt = s.tick + 10; },
    orderCylinder: () => {},
    notifyConservator: () => {},
    // releases once everything is calm again
    endPurge: () => { s.purge = false; s.regulatorBoost = s.leakRate > 0; },
    endIsolation: () => { s.isolationBoost = false; },
  };

  function applyAction(name) {
    const a = ACTIONS[name];
    if (a) a();
  }

  // Visitor steps up to the window ("Je regarde").
  function startViewing() {
    if (s.hologram || s.drawerRetracted) return false;
    if (!s.visitors.length) s.visitors.push(s.tick + 40);
    s.viewingUntil = s.tick + (s.shortSessions ? 10 : 20);
    return true;
  }

  return {
    tick,
    injectFault,
    clearFaults,
    hardReset,
    applyAction,
    startViewing,
    on(fn) { listeners.push(fn); return () => { listeners = listeners.filter((l) => l !== fn); }; },
    get state() { return s; },
  };
}
