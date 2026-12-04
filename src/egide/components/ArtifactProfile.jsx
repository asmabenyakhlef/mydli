const TIMELINE = [
  { year: '2021', text: 'Carottage par le rover Perseverance, cratère Jezero (Mars).' },
  { year: '2033', text: 'Retour sur Terre (scénario du musée), ouverture en salle blanche.' },
  { year: '2038', text: 'Installation dans ÉGIDE, premier affichage public.' },
  { year: '2046', text: 'Exposé au Musée des réussites de l’humanité.' },
];

export default function ArtifactProfile({ reading, incidents, events }) {
  const todayIncidents = events.filter((e) => e.kind === 'incident-open').length;
  const f = reading.flags;
  const status = f.hologram ? 'Au repos · réplique holographique' : f.drawerRetracted ? 'Protégé dans le coffre' : 'En vitrine';
  return (
    <section className="eg-panel eg-artifact" aria-labelledby="eg-artifact-title">
      <div className="eg-artifact-head">
        <svg viewBox="0 0 80 80" className="eg-rock" aria-hidden="true">
          <defs>
            <radialGradient id="eg-rock-g" cx="40%" cy="35%" r="70%">
              <stop offset="0%" stopColor="#F0A070" />
              <stop offset="100%" stopColor="#8A3A1A" />
            </radialGradient>
          </defs>
          <path d="M14 46 L22 24 L40 16 L58 22 L68 40 L60 60 L38 66 L20 60 Z" fill="url(#eg-rock-g)" />
          <path d="M28 34 L36 30 M46 44 L54 40 M30 52 L40 50" stroke="#5a2410" strokeWidth="1.5" />
        </svg>
        <div>
          <p className="eg-kicker">Pièce protégée</p>
          <h2 id="eg-artifact-title" className="eg-h2">Échantillon Jezero-07</h2>
          <p className="eg-muted">Carotte de roche martienne · 14,2 g</p>
        </div>
      </div>
      <p className="eg-text">
        Le premier fragment de Mars rapporté sur Terre. Une molécule d’oxygène, une goutte d’humidité ou une secousse
        suffisent à fausser 3 milliards d’années d’histoire. ÉGIDE le garde dans l’azote pur, sous les yeux du public.
      </p>
      <dl className="eg-facts">
        <div><dt>État</dt><dd>{status}</dd></div>
        <div><dt>Incidents ouverts</dt><dd>{incidents.length}</dd></div>
        <div><dt>Incidents enregistrés</dt><dd>{todayIncidents}</dd></div>
      </dl>
      <h3 className="eg-h3">Historique de conservation</h3>
      <ol className="eg-timeline">
        {TIMELINE.map((t) => (
          <li key={t.year}><span className="eg-year">{t.year}</span> {t.text}</li>
        ))}
      </ol>
    </section>
  );
}
