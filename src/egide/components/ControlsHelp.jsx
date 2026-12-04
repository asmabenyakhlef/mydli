// Game-style controls legend: which mouse button or key does what.

function Mouse({ button }) {
  const on = (b) => (button === b ? 'eg-mouse-on' : '');
  return (
    <svg className="eg-mouse" viewBox="0 0 26 38" aria-hidden="true">
      <path className={`eg-mouse-btn ${on('left')}`} d="M12 2 C6 2 2 6 2 12 V15 H12 Z" />
      <path className={`eg-mouse-btn ${on('right')}`} d="M14 2 C20 2 24 6 24 12 V15 H14 Z" />
      <path className="eg-mouse-body" d="M2 17 H24 V25 C24 31.5 19 36 13 36 C7 36 2 31.5 2 25 Z" />
      <rect className={`eg-mouse-wheel ${on('middle')}`} x="10.5" y="5" width="5" height="9" rx="2.5" />
      {button === 'middle' && <path className="eg-mouse-arrows" d="M13 0.5 l-2 2.2 h4 z M13 18.5 l-2 -2.2 h4 z" />}
    </svg>
  );
}

function Key({ children }) {
  return <kbd className="eg-key-cap">{children}</kbd>;
}

const ROWS = [
  { icon: <Mouse button="left" />, how: 'Glisser', what: 'Tourner la vitrine' },
  { icon: <Mouse button="middle" />, how: 'Molette enfoncée + glisser', what: 'Regarder autour de soi dans la salle' },
  { icon: <Mouse />, how: 'Survoler un capteur', what: 'Afficher sa fiche détaillée' },
  { icon: <Mouse button="left" />, how: 'Cliquer un capteur', what: 'Ouvrir sa courbe' },
  { icon: <span className="eg-keys"><Key>←</Key><Key>→</Key></span>, how: 'Flèches', what: 'Tourner de 15°' },
];

const KEYS = [
  ['S', 'Simulation'],
  ['C', 'Courbes'],
  ['J', 'Journal'],
  ['O', 'Objet'],
  ['V', 'Vue initiale'],
  ['M', 'Son on/off'],
  ['H', 'Cette aide'],
];

export default function ControlsHelp({ open, onToggle }) {
  if (!open) {
    return (
      <button type="button" className="eg-help-fab" onClick={onToggle} aria-label="Afficher les commandes">
        <Mouse button="middle" /> <span>Commandes</span> <Key>H</Key>
      </button>
    );
  }
  return (
    <section className="eg-help" aria-labelledby="eg-help-title">
      <div className="eg-help-head">
        <h2 id="eg-help-title" className="eg-help-title">Commandes</h2>
        <button type="button" className="eg-help-close" onClick={onToggle} aria-label="Masquer les commandes">
          <Key>H</Key> ✕
        </button>
      </div>
      <ul className="eg-help-list">
        {ROWS.map((r, i) => (
          <li key={i}>
            <span className="eg-help-icon">{r.icon}</span>
            <span>
              <span className="eg-help-how">{r.how}</span>
              <span className="eg-help-what">{r.what}</span>
            </span>
          </li>
        ))}
      </ul>
      <ul className="eg-help-keys">
        {KEYS.map(([k, label]) => (
          <li key={k}><Key>{k}</Key> {label}</li>
        ))}
      </ul>
    </section>
  );
}
