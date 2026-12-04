import { lazy, Suspense, useMemo, useRef, useState } from 'react';
import VaultTwin from './VaultTwin.jsx';

const Vault3D = lazy(() => import('./Vault3D.jsx'));

function hasWebGL() {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}

const DEG = Math.PI / 180;

// The 3D stage: the vault turns on its vertical axis (yaw) by drag, slider,
// buttons or arrow keys. Falls back to the 2D cross-section without WebGL.
export default function Stage3D({ reading, levels, online, selected, onSelect, seriesOf, viewRef, children }) {
  const webgl = useMemo(hasWebGL, []);
  const yawRef = useRef({ target: -20 * DEG, current: -20 * DEG, auto: false, dragging: false });
  const sliderRef = useRef(null);
  const drag = useRef(null);
  // Camera orbit (middle mouse button): azimuth and elevation around the vault.
  const camRef = useRef({ theta: 0, phi: 12.6 * DEG, tTheta: 0, tPhi: 12.6 * DEG });
  const resetView = () => { camRef.current.tTheta = 0; camRef.current.tPhi = 12.6 * DEG; };
  if (viewRef) viewRef.current = resetView;
  const [auto, setAuto] = useState(false);

  const rotateBy = (deg) => { yawRef.current.target += deg * DEG; };
  const setYaw = (deg) => { yawRef.current.target = deg * DEG; yawRef.current.current = deg * DEG; };
  const toggleAuto = () => { yawRef.current.auto = !yawRef.current.auto; setAuto(yawRef.current.auto); };

  const onPointerDown = (e) => {
    if (e.button === 1) {
      // wheel click: look around the room
      e.preventDefault();
      drag.current = { x: e.clientX, y: e.clientY, camera: true };
      e.currentTarget.setPointerCapture?.(e.pointerId);
      return;
    }
    if (e.button !== 0) return;
    drag.current = { x: e.clientX, moved: false };
    yawRef.current.dragging = true;
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const onPointerMove = (e) => {
    if (!drag.current) return;
    const dx = e.clientX - drag.current.x;
    drag.current.x = e.clientX;
    if (drag.current.camera) {
      const dy = e.clientY - drag.current.y;
      drag.current.y = e.clientY;
      const c = camRef.current;
      c.tTheta -= dx * 0.006;
      c.tPhi = Math.min(70 * DEG, Math.max(-5 * DEG, c.tPhi + dy * 0.004));
      return;
    }
    if (Math.abs(dx) > 0) drag.current.moved = true;
    yawRef.current.target += dx * 0.01;
  };
  const endDrag = () => { drag.current = null; yawRef.current.dragging = false; };
  // Stops the browser's middle-click autoscroll over the 3D view.
  const onMouseDown = (e) => { if (e.button === 1) e.preventDefault(); };
  const onKeyDown = (e) => {
    if (e.key === 'ArrowLeft') { rotateBy(-15); e.preventDefault(); }
    if (e.key === 'ArrowRight') { rotateBy(15); e.preventDefault(); }
  };

  if (!webgl) {
    return (
      <section className="eg-stage eg-stage-2d">
        {children}
        <VaultTwin reading={reading} levels={levels} online={online} onSelect={onSelect} selected={selected} />
      </section>
    );
  }

  return (
    <section className="eg-stage" aria-label="Jumeau numérique 3D de la vitrine ÉGIDE">
      <div
        className={`eg-canvas ${online ? '' : 'is-offline'}`}
        onPointerDown={onPointerDown}
        onMouseDown={onMouseDown}
        onAuxClick={(e) => e.preventDefault()}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onPointerLeave={endDrag}
        onKeyDown={onKeyDown}
        tabIndex={0}
        role="application"
        aria-roledescription="vue 3D"
        aria-label="Vitrine ÉGIDE en 3D. Glisser ou flèches gauche/droite pour la faire pivoter, clic molette et glisser pour tourner la caméra dans la salle."
      >
        <Suspense fallback={<div className="eg-loading">Chargement du jumeau 3D…</div>}>
          <Vault3D reading={reading} levels={levels} online={online} selected={selected} onSelect={onSelect} yawRef={yawRef} sliderRef={sliderRef} camRef={camRef} seriesOf={seriesOf} />
        </Suspense>
      </div>

      {children}

      <div className="eg-yaw" role="group" aria-label="Rotation en lacet">
        <button type="button" className="eg-icon-btn" onClick={() => rotateBy(-45)} aria-label="Tourner de 45° à gauche">⟲</button>
        <label className="eg-yaw-slider">
          <span>Lacet</span>
          <input
            ref={sliderRef}
            type="range"
            min="0"
            max="359"
            defaultValue="340"
            onInput={(e) => { setYaw(Number(e.target.value)); e.target.parentElement.querySelector('output').textContent = `${e.target.value}°`; }}
            aria-label="Angle de lacet en degrés"
          />
          <output>340°</output>
        </label>
        <button type="button" className="eg-icon-btn" onClick={() => rotateBy(45)} aria-label="Tourner de 45° à droite">⟳</button>
        <button type="button" className={`eg-chip-btn ${auto ? 'is-on' : ''}`} onClick={toggleAuto} aria-pressed={auto}>Auto</button>
        <button type="button" className="eg-chip-btn" onClick={() => setYaw(340)}>Face</button>
        <button type="button" className="eg-chip-btn" onClick={resetView}>Vue</button>
      </div>
    </section>
  );
}
