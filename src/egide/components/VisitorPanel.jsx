import { LEVEL } from '../config/sensors.js';

export default function VisitorPanel({ reading, levels, onView, online }) {
  const v = reading.values;
  const f = reading.flags;
  // Calm budget: the visitor-facing view of vibration + crowd.
  const load = Math.min(1, (v.vibration / 150) * 0.6 + (v.visitors / 18) * 0.4);
  const calm = Math.round((1 - load) * 100);
  const zoneLevel = Math.max(levels.vibration, levels.visitors);
  const message = f.zoneClosed
    ? 'Zone complète : merci de patienter, la réplique holographique reste visible.'
    : zoneLevel === LEVEL.CRITICAL
      ? 'Secousse : l’échantillon se met à l’abri.'
      : zoneLevel === LEVEL.WARNING
        ? 'Approchez doucement, l’échantillon est fragile.'
        : 'Bienvenue. Approchez-vous pour observer le grain au microscope.';
  const dosePct = Math.min(100, (v.lightDose / 150) * 100);
  const canView = online && !f.drawerRetracted && !f.hologram;

  return (
    <section className="eg-panel eg-visitor" aria-labelledby="eg-visitor-title">
      <h2 id="eg-visitor-title" className="eg-h2">Le pacte du calme</h2>
      <div className="eg-meter" aria-label={`Budget de calme ${calm} %`}>
        <div className="eg-meter-top"><span>Budget de calme</span><strong>{calm} %</strong></div>
        <div className="eg-bar"><div className={`eg-bar-fill ${calm < 30 ? 's-critical' : calm < 55 ? 's-warning' : 's-normal'}`} style={{ width: `${calm}%` }} /></div>
      </div>
      <p className={`eg-floor-msg s-${zoneLevel === 2 ? 'critical' : zoneLevel === 1 ? 'warning' : 'normal'}`}>
        <span className="eg-muted">Message au sol :</span> « {message} »
      </p>
      <div className="eg-meter">
        <div className="eg-meter-top"><span>Lumière reçue aujourd’hui</span><strong>{Math.round(v.lightDose)} / 150 lux·h</strong></div>
        <div className="eg-bar"><div className={`eg-bar-fill ${dosePct >= 100 ? 's-critical' : dosePct >= 80 ? 's-warning' : 's-normal'}`} style={{ width: `${dosePct}%` }} /></div>
      </div>
      <button type="button" className="eg-btn eg-view" onClick={onView} disabled={!canView}>
        {f.viewing ? 'Observation en cours…' : 'Je regarde (simuler un visiteur)'}
      </button>
      <p className="eg-muted eg-small">Chaque observation allume 50 lux sur l’échantillon et consomme son budget lumière du jour.</p>
    </section>
  );
}
