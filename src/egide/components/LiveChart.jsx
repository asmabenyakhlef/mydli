import { useEffect, useRef } from 'react';
import { Chart, LineController, LineElement, PointElement, LinearScale, CategoryScale, Filler, Tooltip, Decimation } from 'chart.js';
import { SENSORS, SENSOR_BY_ID } from '../config/sensors.js';
import { fmt } from '../format.js';

Chart.register(LineController, LineElement, PointElement, LinearScale, CategoryScale, Filler, Tooltip, Decimation);

const WINDOW = 600; // 10 minutes of real time = one museum day
const C = { line: '#E0763C', warn: '#F2B134', crit: '#E5484D', grid: 'rgba(160,175,210,0.12)', tick: '#8C97B5' };

function thresholdLines(def, n) {
  const out = [];
  const add = (v, color, label) => out.push({ label, data: Array(n).fill(v), borderColor: color, borderDash: [6, 4], borderWidth: 1.2, pointRadius: 0, fill: false });
  if (def.warn.above !== undefined) add(def.warn.above, C.warn, 'Seuil vigilance');
  if (def.warn.below !== undefined) add(def.warn.below, C.warn, 'Seuil vigilance bas');
  if (def.crit.above !== undefined) add(def.crit.above, C.crit, 'Seuil critique');
  if (def.crit.below !== undefined) add(def.crit.below, C.crit, 'Seuil critique bas');
  return out;
}

export default function LiveChart({ core, selected, onSelect }) {
  const canvasRef = useRef(null);
  const chartRef = useRef(null);
  const def = SENSOR_BY_ID[selected];

  useEffect(() => {
    const chart = new Chart(canvasRef.current, {
      type: 'line',
      data: { labels: [], datasets: [] },
      options: {
        animation: false,
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        plugins: { legend: { display: false }, tooltip: { enabled: true } },
        scales: {
          x: { ticks: { color: C.tick, maxTicksLimit: 8, maxRotation: 0 }, grid: { color: C.grid } },
          y: { ticks: { color: C.tick }, grid: { color: C.grid } },
        },
      },
    });
    chartRef.current = chart;
    return () => chart.destroy();
  }, []);

  // Repaint on every core tick (cheap: no animation, fixed window).
  const version = core.getVersion();
  useEffect(() => {
    const chart = chartRef.current;
    if (!chart) return;
    const values = core.series(selected).slice(-WINDOW);
    const labels = core.times().slice(-WINDOW);
    chart.data.labels = labels;
    chart.data.datasets = [
      { label: def.label, data: values, borderColor: C.line, backgroundColor: 'rgba(224,118,60,0.12)', borderWidth: 2, pointRadius: 0, fill: true, tension: 0.2 },
      ...thresholdLines(def, values.length),
    ];
    chart.options.scales.y.suggestedMin = def.chartMin;
    chart.options.scales.y.suggestedMax = def.chartMax;
    chart.update('none');
  }, [version, selected, core, def]);

  const series = core.series(selected);
  const latest = series.at(-1);

  return (
    <section className="eg-panel eg-chart" aria-labelledby="eg-chart-title">
      <div className="eg-panel-head">
        <h2 id="eg-chart-title" className="eg-h2">Historique · {def.label}</h2>
        <label className="eg-select-wrap">
          <span className="eg-sr">Capteur affiché</span>
          <select value={selected} onChange={(e) => onSelect(e.target.value)} className="eg-select">
            {SENSORS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
          </select>
        </label>
      </div>
      <div className="eg-chart-box">
        <canvas ref={canvasRef} role="img" aria-label={`Courbe ${def.label}, dernière valeur ${fmt(def, latest)} ${def.unit}`} />
      </div>
      <p className="eg-legend">
        <span className="eg-key k-line" /> Mesure ({def.unit}) <span className="eg-key k-warn" /> Seuil vigilance <span className="eg-key k-crit" /> Seuil critique
        <span className="eg-muted"> · 10 dernières minutes (= une journée muséale)</span>
      </p>
    </section>
  );
}
