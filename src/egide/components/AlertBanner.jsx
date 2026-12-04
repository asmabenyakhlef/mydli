import { SENSOR_BY_ID } from '../config/sensors.js';
import { ACTION_LABELS, MESSAGES } from '../logic/alerts.js';

export default function AlertBanner({ incidents, globalState, conn }) {
  if (globalState === 'offline') {
    return (
      <div className="eg-banner s-offline" role="alert" aria-live="assertive">
        <strong>Connexion perdue avec le hub CHRONOS.</strong> Le contrôleur de sécurité local continue de protéger
        l’échantillon. {conn.buffered} mesures attendent d’être rejouées.
      </div>
    );
  }
  const sorted = [...incidents].sort((a, b) => (a.level === b.level ? 0 : a.level === 'critical' ? -1 : 1));
  const top = sorted[0];
  return (
    <div className="eg-banner-slot" aria-live="assertive">
      {top && (
        <div className={`eg-banner s-${top.level}`} role="alert">
          <div>
            <strong>{top.level === 'critical' ? 'ALERTE CRITIQUE' : 'VIGILANCE'} · {top.id}</strong>{' '}
            {MESSAGES[top.sensorId][top.level === 'critical' ? 2 : 1]}
            {top.actions.length > 0 && (
              <span className="eg-banner-actions"> Action automatique : {top.actions.map((a) => ACTION_LABELS[a]).join(' · ')}.</span>
            )}
          </div>
          {sorted.length > 1 && (
            <span className="eg-banner-more">
              +{sorted.length - 1} autre{sorted.length > 2 ? 's' : ''} : {sorted.slice(1).map((i) => SENSOR_BY_ID[i.sensorId].short).join(', ')}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
