import { useEffect, useRef, useSyncExternalStore } from 'react';
import { createEgideCore } from './core.js';

// One core per mounted twin. React only subscribes; all logic lives in plain modules.
export function useEgide(options) {
  const ref = useRef(null);
  if (ref.current === null) ref.current = createEgideCore(options);
  const core = ref.current;

  useSyncExternalStore(core.subscribe, core.getVersion);

  useEffect(() => {
    core.start();
    // Pause while the tab is hidden, resume cleanly when it comes back.
    const onVis = () => (document.hidden ? core.stop() : core.start());
    document.addEventListener('visibilitychange', onVis);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      core.stop();
    };
  }, [core]);

  return core;
}
