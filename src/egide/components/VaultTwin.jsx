import { LEVEL } from '../config/sensors.js';
import { LEVEL_UI, fmt } from '../format.js';
import { SENSOR_BY_ID } from '../config/sensors.js';

// Living cross-section of the vault. Every visual state is driven by the
// simulated flags and levels, never by the buttons directly.

const PARTICLES = Array.from({ length: 18 }, (_, i) => ({
  x: 132 + ((i * 53) % 136),
  y: 80 + ((i * 97) % 190),
  d: 4 + (i % 5),
  delay: -(i * 0.7),
}));

const HOTSPOTS = [
  { id: 'o2', x: 268, y: 96, side: 'right' },
  { id: 'pressure', x: 132, y: 96, side: 'left' },
  { id: 'temp', x: 268, y: 250, side: 'right' },
  { id: 'frost', x: 132, y: 250, side: 'left' },
  { id: 'vibration', x: 290, y: 327, side: 'right' },
];

const levelKey = (l) => LEVEL_UI[l].key;

export default function VaultTwin({ reading, levels, online, onSelect, selected }) {
  const f = reading.flags;
  const atmo = Math.max(levels.o2, levels.pressure, levels.frost, levels.temp);
  const zone = Math.max(levels.visitors, levels.vibration);
  const visitors = reading.values.visitors;

  const dots = Array.from({ length: Math.min(visitors, 40) }, (_, i) => {
    const a = (i * 137.5 * Math.PI) / 180;
    const r = 0.72 + ((i * 7) % 5) * 0.06;
    return { x: 200 + Math.cos(a) * 170 * r, y: 386 + Math.sin(a) * 26 * r, k: i };
  });

  const caption = f.hologram
    ? 'Réplique holographique affichée : l’échantillon réel se repose.'
    : f.drawerRetracted
      ? 'Échantillon rentré dans le coffre antisismique.'
      : f.viewing
        ? 'Un visiteur observe : éclairage 50 lux, vue microscope ouverte.'
        : 'Échantillon en vitrine, atmosphère d’azote pur.';

  return (
    <section className="eg-panel eg-twin" aria-labelledby="eg-twin-title">
      <div className="eg-panel-head">
        <h2 id="eg-twin-title" className="eg-h2">Jumeau numérique</h2>
        <div className="eg-chips">
          {f.purge && <span className="eg-chip s-critical">Purge N₂</span>}
          {!f.purge && f.regulatorBoost && <span className="eg-chip s-warning">Débit N₂ +</span>}
          {f.isolationBoost && <span className="eg-chip s-warning">Isolation active</span>}
          {f.backupCooling && <span className="eg-chip s-warning">Froid de secours</span>}
          {f.zoneClosed && <span className="eg-chip s-critical">Zone fermée</span>}
          {f.leak && <span className="eg-chip s-critical">Fuite joint</span>}
        </div>
      </div>

      <svg
        viewBox="0 0 400 430"
        className={`eg-vault ${online ? '' : 'is-offline'} ${f.purge ? 'is-purging' : ''}`}
        role="img"
        aria-label={`Coupe de la vitrine ÉGIDE. ${caption}`}
      >
        <defs>
          <linearGradient id="eg-glass" x1="0" x2="1">
            <stop offset="0" stopColor="var(--eg-glass-edge)" stopOpacity="0.35" />
            <stop offset="0.5" stopColor="var(--eg-glass-edge)" stopOpacity="0.06" />
            <stop offset="1" stopColor="var(--eg-glass-edge)" stopOpacity="0.3" />
          </linearGradient>
          <linearGradient id="eg-beam" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#FFF3D6" stopOpacity="0.55" />
            <stop offset="1" stopColor="#FFF3D6" stopOpacity="0" />
          </linearGradient>
 <clipPath id="eg-clip"><rect x="100" y="40" width="200" height="310" /></clipPath>
          <radialGradient id="eg-sample" cx="40%" cy="35%" r="70%">
            <stop offset="0%" stopColor="#F0A070" />
            <stop offset="100%" stopColor="#8A3A1A" />
          </radialGradient>
        </defs>

        {/* floor halo + visitors */}
        <g className={`eg-halo s-${levelKey(zone)}`}>
          <ellipse cx="200" cy="386" rx="180" ry="30" className="eg-halo-ring" />
          <ellipse cx="200" cy="386" rx="120" ry="18" className="eg-halo-inner" />
        </g>
        {dots.map((d) => (
          <circle key={d.k} cx={d.x} cy={d.y} r="4" className="eg-visitor" />
        ))}

        {/* base: safe drawer + active isolation */}
        <g className="eg-base">
          <rect x="110" y="298" width="180" height="58" rx="8" className="eg-base-body" />
          <rect x="150" y="312" width="100" height="30" rx="4" className="eg-safe" />
          {!f.drawerRetracted && <text x="200" y="331" textAnchor="middle" className="eg-svg-small">COFFRE</text>}
          <path d="M118 300 q10 -8 20 0 t20 0 t20 0 t20 0 t20 0 t20 0 t20 0 t20 0" className={`eg-iso ${f.isolationBoost ? 'is-boost' : ''}`} />
        </g>

        {/* glass cylinder */}
        <g className={`eg-glass s-${levelKey(atmo)}`}>
          <rect x="120" y="60" width="160" height="236" rx="22" fill="url(#eg-glass)" className="eg-glass-body" />
          <rect x="112" y="52" width="176" height="14" rx="6" className="eg-cap" />
          {f.leak && <path d="M246 54 l6 6 l-4 4 l7 7" className="eg-crack" />}
        </g>

        {/* nitrogen particles */}
        <g className="eg-particles" aria-hidden="true">
          {PARTICLES.map((p, i) => (
            <circle key={i} cx={p.x} cy={p.y} r="1.6" style={{ animationDuration: `${p.d}s`, animationDelay: `${p.delay}s` }} />
          ))}
        </g>

        {/* viewing light */}
        {f.viewing && !f.hologram && !f.drawerRetracted && <path d="M178 66 L222 66 L248 230 L152 230 Z" fill="url(#eg-beam)" />}

        {/* sample on stage, slides into the safe when retracted */}
        <g clipPath="url(#eg-clip)">
        <g className="eg-stage" style={{ transform: `translateY(${f.drawerRetracted ? 110 : 0}px)` }}>
          <rect x="170" y="226" width="60" height="6" rx="2" className="eg-stage-plate" />
          <line x1="200" y1="232" x2="200" y2="296" className="eg-stage-rod" />
          {f.hologram ? (
            <g className="eg-holo">
              <path d="M178 222 L184 204 L198 198 L214 202 L222 214 L216 224 Z" />
              <text x="200" y="190" textAnchor="middle" className="eg-svg-small">RÉPLIQUE</text>
            </g>
          ) : (
            <path d="M178 224 L184 206 L198 199 L214 203 L222 215 L216 225 Z" fill="url(#eg-sample)" className="eg-sample" />
          )}
        </g>
        </g>

        {/* sensor hotspots */}
        {HOTSPOTS.map((h) => {
          const def = SENSOR_BY_ID[h.id];
          const k = levelKey(levels[h.id]);
          const left = h.side === 'left';
          const lx = left ? h.x - 14 : h.x + 14;
          return (
            <g
              key={h.id}
              className={`eg-hot s-${k} ${selected === h.id ? 'is-selected' : ''}`}
              onClick={() => onSelect(h.id)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && onSelect(h.id)}
              aria-label={`${def.label} : ${fmt(def, reading.values[h.id])} ${def.unit}, ${LEVEL_UI[levels[h.id]].word}`}
            >
              <circle cx={h.x} cy={h.y} r="7" className="eg-hot-dot" />
              <text x={lx} y={h.y - 3} textAnchor={left ? 'end' : 'start'} className="eg-hot-label">{def.short}</text>
              <text x={lx} y={h.y + 11} textAnchor={left ? 'end' : 'start'} className="eg-hot-value">
                {fmt(def, reading.values[h.id])} {def.unit}
              </text>
            </g>
          );
        })}
      </svg>
      <p className="eg-caption">{caption}{levels.vibration > LEVEL.NORMAL || levels.visitors > LEVEL.NORMAL ? ' Halo au sol : « Approchez doucement ».' : ''}</p>
    </section>
  );
}
