// Alert manager: one open incident per sensor, escalation updates the same
// incident (no duplicates), automatic actions are sent back to the engine.

import { SENSOR_BY_ID, LEVEL } from '../config/sensors.js';

export const ACTION_LABELS = {
  regulatorBoost: 'Débit d’azote augmenté',
  notifyConservator: 'Conservatrice d’astreinte prévenue',
  purge: 'Purge à l’azote déclenchée',
  retractDrawer: 'Échantillon rentré dans le coffre antisismique',
  releaseDrawer: 'Échantillon remonté en vitrine',
  isolationBoost: 'Socle d’isolation active renforcé',
  closeZone: 'Zone fermée, réplique holographique affichée',
  reopenZone: 'Zone de visite rouverte',
  backupCooling: 'Module Peltier de secours démarré',
  shortSessions: 'Sessions d’observation réduites à 10 s',
  hologram: 'Échantillon au repos : réplique holographique',
  orderCylinder: 'Commande d’une bouteille d’azote',
  swapCylinder: 'Bascule sur la bouteille de secours',
  endPurge: 'Purge terminée, régulation normale',
  endIsolation: 'Socle d’isolation en mode normal',
};

// Actions per sensor and level.
const RESPONSES = {
  o2: { 1: ['regulatorBoost', 'notifyConservator'], 2: ['purge', 'retractDrawer'] },
  pressure: { 1: ['regulatorBoost', 'notifyConservator'], 2: ['purge', 'retractDrawer'] },
  frost: { 1: ['regulatorBoost'], 2: ['purge', 'retractDrawer'] },
  vibration: { 1: ['isolationBoost'], 2: ['isolationBoost', 'retractDrawer'] },
  visitors: { 1: [], 2: ['closeZone'] },
  temp: { 1: ['backupCooling'], 2: ['backupCooling', 'retractDrawer'] },
  lightDose: { 1: ['shortSessions'], 2: ['hologram'] },
  n2: { 1: ['orderCylinder'], 2: ['swapCylinder'] },
};

export const MESSAGES = {
  o2: { 1: 'Oxygène en hausse dans la chambre : possible micro-fuite.', 2: 'Contamination à l’oxygène : intégrité de l’échantillon menacée.' },
  pressure: { 1: 'Surpression d’azote faible : le joint fuit peut-être.', 2: 'Perte de surpression : l’air du hall peut entrer.' },
  frost: { 1: 'Humidité en hausse dans la chambre.', 2: 'Humidité critique dans la chambre.' },
  vibration: { 1: 'Vibrations élevées autour du socle.', 2: 'Secousse détectée : protection de l’échantillon.' },
  visitors: { 1: 'Zone de visite très fréquentée.', 2: 'Zone saturée : accès temporairement fermé.' },
  temp: { 1: 'Température de la chambre hors consigne.', 2: 'Température critique : refroidissement défaillant.' },
  lightDose: { 1: 'Budget lumière du jour bientôt épuisé (80 %).', 2: 'Budget lumière épuisé : l’échantillon se repose.' },
  n2: { 1: 'Réserve d’azote basse.', 2: 'Réserve d’azote critique.' },
};

const DRAWER_SENSORS = ['o2', 'pressure', 'frost', 'vibration', 'temp'];
const PURGE_SENSORS = ['o2', 'pressure', 'frost'];

export function createAlertManager({ engine, history }) {
  const open = new Map(); // sensorId -> incident
  let counter = history.nextIncidentNumber();
  let calmTicks = { drawer: 0, purge: 0, vibration: 0, zone: 0 };

  // An action whose effect is already active is not repeated (no duplicate log lines).
  const alreadyActive = (name) => {
    const st = engine.state;
    return {
      purge: st.purge, retractDrawer: st.drawerRetracted, isolationBoost: st.isolationBoost,
      closeZone: st.zoneClosed, hologram: st.hologram, regulatorBoost: st.regulatorBoost,
      backupCooling: st.backupCooling, shortSessions: st.shortSessions,
    }[name] ?? false;
  };

  function act(names, incident, reading) {
    for (const name of names) {
      if (incident && incident.actions.includes(name)) continue; // never repeat an action
      const notifiedElsewhere = name === 'notifyConservator' && [...open.values()].some((i) => i !== incident && i.actions.includes(name));
      if (alreadyActive(name) || notifiedElsewhere) { if (incident) incident.actions.push(name); continue; }
      engine.applyAction(name);
      if (incident) incident.actions.push(name);
      history.add({ kind: 'action', level: incident?.level ?? 'info', sensorId: incident?.sensorId, text: ACTION_LABELS[name] ?? name, museumTime: reading?.museumTime });
    }
  }

  function onChange(change, reading) {
    const def = SENSOR_BY_ID[change.sensorId];
    const fmt = (v) => `${v.toFixed(def.decimals)} ${def.unit}`;
    const levelName = change.to === LEVEL.CRITICAL ? 'critical' : 'warning';

    if (change.to > LEVEL.NORMAL) {
      let inc = open.get(change.sensorId);
      if (!inc) {
        counter += 1;
        inc = {
          id: `INC-${String(counter).padStart(4, '0')}`,
          sensorId: change.sensorId,
          level: levelName,
          openedAt: reading.t,
          openedTick: reading.tick,
          openedMuseumTime: reading.museumTime,
          peak: change.value,
          actions: [],
          reason: change.reason,
        };
        open.set(change.sensorId, inc);
        history.add({
          kind: 'incident-open', level: levelName, sensorId: change.sensorId, incidentId: inc.id, museumTime: reading.museumTime,
          text: `${inc.id} ouvert — ${def.label} : ${fmt(change.value)}${change.reason === 'rate' ? ' (hausse rapide)' : ''}. ${MESSAGES[change.sensorId][change.to]}`,
        });
      } else if (change.to > (inc.level === 'critical' ? 2 : 1)) {
        inc.level = levelName;
        history.add({
          kind: 'incident-escalate', level: levelName, sensorId: change.sensorId, incidentId: inc.id, museumTime: reading.museumTime,
          text: `${inc.id} passe en CRITIQUE — ${def.label} : ${fmt(change.value)}. ${MESSAGES[change.sensorId][change.to]}`,
        });
      } else {
        inc.level = levelName; // de-escalation critical -> warning
        history.add({ kind: 'incident-update', level: levelName, sensorId: change.sensorId, incidentId: inc.id, museumTime: reading.museumTime, text: `${inc.id} redescend en vigilance — ${def.label} : ${fmt(change.value)}.` });
      }
      act(RESPONSES[change.sensorId][change.to] ?? [], inc, reading);
    } else {
      const inc = open.get(change.sensorId);
      if (inc) {
        open.delete(change.sensorId);
        const secs = reading.tick - inc.openedTick; // 1 tick = 1 s
        history.add({
          kind: 'incident-resolve', level: 'resolved', sensorId: change.sensorId, incidentId: inc.id, museumTime: reading.museumTime,
          text: `${inc.id} résolu après ${secs} s — ${def.label} revenu à ${fmt(change.value)}. Pic : ${fmt(inc.peak)}.`,
        });
      }
    }
  }

  // Called on every reading: tracks peaks and releases safety actions once calm.
  function onReading(reading) {
    for (const inc of open.values()) {
      const v = reading.values[inc.sensorId];
      const def = SENSOR_BY_ID[inc.sensorId];
      const worse = def.crit.below !== undefined && def.crit.above === undefined ? v < inc.peak : v > inc.peak;
      if (worse) inc.peak = v;
    }
    const f = reading.flags;
    const anyCrit = (ids) => ids.some((id) => open.get(id)?.level === 'critical');
    const anyOpen = (ids) => ids.some((id) => open.has(id));

    calmTicks.drawer = f.drawerRetracted && !anyCrit(DRAWER_SENSORS) ? calmTicks.drawer + 1 : 0;
    if (calmTicks.drawer >= 20) { act(['releaseDrawer'], null, reading); calmTicks.drawer = 0; }

    // Purge stops once no atmosphere sensor is critical; the regulator boost stays while a leak remains.
    const purgeActive = f.purge || (f.regulatorBoost && !f.leak);
    const purgeCalm = f.purge ? !anyCrit(PURGE_SENSORS) : !anyOpen(PURGE_SENSORS);
    calmTicks.purge = purgeActive && purgeCalm ? calmTicks.purge + 1 : 0;
    if (calmTicks.purge >= 10) { act(['endPurge'], null, reading); calmTicks.purge = 0; }

    calmTicks.vibration = f.isolationBoost && !open.has('vibration') ? calmTicks.vibration + 1 : 0;
    if (calmTicks.vibration >= 15) { act(['endIsolation'], null, reading); calmTicks.vibration = 0; }

    calmTicks.zone = f.zoneClosed && !open.has('visitors') ? calmTicks.zone + 1 : 0;
    if (calmTicks.zone >= 10) { act(['reopenZone'], null, reading); calmTicks.zone = 0; }
  }

  return {
    onChange,
    onReading,
    openIncidents: () => [...open.values()],
    reset() { open.clear(); calmTicks = { drawer: 0, purge: 0, vibration: 0, zone: 0 }; },
  };
}
