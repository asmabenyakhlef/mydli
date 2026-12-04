import { useEffect, useRef, useState } from 'react';
import { sfx, unlock, isMuted, setMuted, onMuteChange } from './sound.js';

// Plays a sound when the connected vault changes state: sample hidden in the
// safe or shown again, hologram, nitrogen purge, observation light, zone
// closed, alert level changes and network loss. Returns [muted, toggleMute].
export function useSoundEffects({ reading, globalState, online }) {
  const prev = useRef(null);
  const [muted, setM] = useState(isMuted());

  // Audio may only start after a user gesture.
  useEffect(() => {
    const go = () => unlock();
    window.addEventListener('pointerdown', go);
    window.addEventListener('keydown', go);
    const off = onMuteChange(setM);
    return () => { window.removeEventListener('pointerdown', go); window.removeEventListener('keydown', go); off(); };
  }, []);

  const f = reading?.flags;
  useEffect(() => {
    if (!f) return;
    const now = {
      drawer: f.drawerRetracted, holo: f.hologram, purge: f.purge, viewing: f.viewing,
      zone: f.zoneClosed, state: globalState, online,
    };
    const p = prev.current;
    prev.current = now;
    if (!p) return; // no sound for the initial state

    if (now.drawer && !p.drawer) sfx.hide();
    if (!now.drawer && p.drawer) sfx.reveal();
    if (now.holo && !p.holo) sfx.hologramOn();
    if (!now.holo && p.holo) sfx.hologramOff();
    if (now.purge && !p.purge) sfx.purge();
    if (now.viewing && !p.viewing) sfx.lightOn();
    if (now.zone && !p.zone) sfx.barrier();

    if (!now.online && p.online) sfx.offline();
    else if (now.online && !p.online) sfx.online();
    else if (now.state !== p.state) {
      if (now.state === 'critical') sfx.critical();
      else if (now.state === 'warning' && p.state === 'normal') sfx.warning();
      else if (now.state === 'normal') sfx.resolved();
    }
  });

  // Soft reminder pulse while an alert stays critical.
  useEffect(() => {
    if (globalState !== 'critical') return undefined;
    const id = setInterval(() => sfx.criticalPulse(), 4000);
    return () => clearInterval(id);
  }, [globalState]);

  return [muted, () => { unlock(); setMuted(!isMuted()); }];
}
