// Sensor definitions for ÉGIDE (CHR-MARS-01).
// Thresholds are illustrative design values for this fictional exhibit,
// not universal conservation standards.
//
// warn / crit: { above?: number, below?: number }
// hyst: absolute margin a value must move back inside a threshold before it clears.

export const SENSORS = [
  {
    id: 'o2', label: 'Oxygène dans la chambre', short: 'O₂', unit: 'ppm', decimals: 1,
    hint: 'Doit rester sous 50 ppm', normal: '5–20',
    warn: { above: 50 }, crit: { above: 200 }, hyst: 8, debounce: 2,
    rate: { perMinute: 5 }, chartMax: 400,
  },
  {
    id: 'pressure', label: 'Surpression N₂', short: 'ΔP', unit: 'Pa', decimals: 0,
    hint: 'Empêche l’air d’entrer', normal: '200–300',
    warn: { below: 150 }, crit: { below: 80 }, hyst: 15, debounce: 2, chartMin: 0, chartMax: 350,
  },
  {
    id: 'temp', label: 'Température chambre', short: 'T°', unit: '°C', decimals: 2,
    hint: 'Consigne 4,0 °C', normal: '3,5–4,5',
    warn: { above: 5.5, below: 2.5 }, crit: { above: 7.0, below: 1.0 }, hyst: 0.4, debounce: 3,
    chartMin: 0, chartMax: 10,
  },
  {
    id: 'frost', label: 'Point de givre', short: 'Givre', unit: '°C', decimals: 1,
    hint: 'Atmosphère très sèche', normal: '< −40',
    warn: { above: -30 }, crit: { above: -20 }, hyst: 3, debounce: 3, chartMin: -55, chartMax: -10,
  },
  {
    id: 'vibration', label: 'Vibration du socle', short: 'Vib.', unit: 'µm/s', decimals: 0,
    hint: 'Calme mécanique', normal: '10–60',
    warn: { above: 150 }, crit: { above: 500 }, hyst: 20, debounce: 2, chartMin: 0, chartMax: 700,
  },
  {
    id: 'visitors', label: 'Visiteurs dans la zone', short: 'Zone', unit: 'visiteurs', decimals: 0,
    hint: 'Rayon de 3 m (radar anonyme)', normal: '0–12',
    warn: { above: 18 }, crit: { above: 25 }, hyst: 2, debounce: 3, chartMin: 0, chartMax: 35,
  },
  {
    id: 'lightDose', label: 'Dose de lumière du jour', short: 'Lux·h', unit: 'lux·h', decimals: 0,
    hint: 'Budget quotidien 150 lux·h', normal: '< 120',
    warn: { above: 120 }, crit: { above: 150 }, hyst: 5, debounce: 1, chartMin: 0, chartMax: 180,
  },
  {
    id: 'n2', label: 'Réserve d’azote', short: 'N₂', unit: 'bar', decimals: 1,
    hint: 'Bouteille de 200 bar', normal: '60–200',
    warn: { below: 60 }, crit: { below: 25 }, hyst: 5, debounce: 3, chartMin: 0, chartMax: 200,
  },
];

export const SENSOR_BY_ID = Object.fromEntries(SENSORS.map((s) => [s.id, s]));

export const LEVEL = { NORMAL: 0, WARNING: 1, CRITICAL: 2 };
export const LEVEL_NAME = ['normal', 'warning', 'critical'];

export const DEVICE = {
  id: 'CHR-MARS-01',
  name: 'ÉGIDE',
  subtitle: 'Le reliquaire connecté du premier échantillon martien',
  network: 'CHRONOS',
  firmware: 'egide-fw 4.12.0',
  location: 'Hall « L’Humanité dans l’espace (2006–2046) »',
};
