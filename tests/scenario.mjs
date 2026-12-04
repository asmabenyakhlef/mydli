// Headless trace of the demo scenarios: node tests/scenario.mjs [fault]
import { createEgideCore } from '../src/egide/core.js';
const fault = process.argv[2] ?? 'leak';
const core = createEgideCore({ persist: false, prefillTicks: Number(process.argv[3] ?? 300) });
const show = (label) => {
  const r = core.latest(); const v = r.values;
  console.log(String(label).padEnd(5), r.museumTime, `O2=${v.o2.toFixed(1)} P=${v.pressure.toFixed(0)} T=${v.temp.toFixed(2)} fr=${v.frost.toFixed(1)} vib=${v.vibration.toFixed(0)} vis=${v.visitors} dose=${v.lightDose.toFixed(0)} n2=${v.n2.toFixed(1)}`, Object.values(core.levels()).join(''), r.flags.drawerRetracted ? 'DRAWER' : '', r.flags.purge ? 'PURGE' : '', r.flags.zoneClosed ? 'ZONE-CLOSED' : '', r.flags.hologram ? 'HOLO' : '', r.device.online ? '' : 'OFFLINE');
};
show('pre');
core.simulateExceedance(fault);
show(0);
for (let i = 1; i <= 90; i += 1) { core.step(); if (i <= 12 || i % 5 === 0) show(i); }
core.restoreNormal();
for (let i = 1; i <= 60; i += 1) { core.step(); if (i % 5 === 0) show('R' + i); }
console.log('\nEVENTS (oldest first):');
core.events().slice().reverse().forEach((e) => console.log(' ', e.museumTime ?? '', `[${e.level}]`, e.text));
