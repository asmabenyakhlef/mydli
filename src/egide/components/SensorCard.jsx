import { fmt, LEVEL_UI, thresholdText } from '../format.js';

export function Sparkline({ data, def }) {
  const pts = data.slice(-120);
  if (pts.length < 2) return null;
  const lo = Math.min(...pts, def.warn.below ?? Infinity);
  const hi = Math.max(...pts, def.warn.above ?? -Infinity);
  const span = hi - lo || 1;
  const x = (i) => (i / (pts.length - 1)) * 100;
  const y = (v) => 28 - ((v - lo) / span) * 26;
  const warnY = def.warn.above !== undefined ? y(def.warn.above) : y(def.warn.below);
  return (
    <svg className="eg-spark" viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden="true">
      <line x1="0" x2="100" y1={warnY} y2={warnY} className="eg-spark-warn" />
      <polyline points={pts.map((v, i) => `${x(i)},${y(v)}`).join(' ')} className="eg-spark-line" />
    </svg>
  );
}

// Trend arrow over the last 30 s.
export function trendOf(def, value, series) {
  const prev = series.at(-31) ?? series[0];
  const delta = value - prev;
  const scale = Math.abs(def.warn.above ?? def.warn.below ?? 1) * 0.02;
  return Math.abs(delta) < scale ? '→' : delta > 0 ? '↗' : '↘';
}

export default function SensorCard({ def, value, series, level, stale, selected, onSelect }) {
  const ui = LEVEL_UI[level];
  const trend = trendOf(def, value, series);
  return (
    <button
      type="button"
      className={`eg-card s-${ui.key} ${stale ? 'is-stale' : ''} ${selected ? 'is-selected' : ''}`}
      onClick={onSelect}
      aria-pressed={selected}
      title={thresholdText(def)}
    >
      <div className="eg-card-top">
        <span className="eg-card-label">{def.label}</span>
        <span className={`eg-level s-${ui.key}`}><span aria-hidden="true">{ui.icon}</span> {ui.word}</span>
      </div>
      <div className="eg-card-value">
        <span className="eg-num">{fmt(def, value)}</span> <span className="eg-unit">{def.unit}</span>
        <span className="eg-trend" aria-label="tendance sur 30 s">{trend}</span>
      </div>
      <Sparkline data={series} def={def} />
      <div className="eg-card-hint">{def.hint}</div>
    </button>
  );
}
