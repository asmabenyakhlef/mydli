import { LEVEL } from './config/sensors.js';

export const fmt = (def, v) =>
  v === undefined || v === null ? '—' : v.toLocaleString('fr-FR', { minimumFractionDigits: def.decimals, maximumFractionDigits: def.decimals });

export const LEVEL_UI = {
  [LEVEL.NORMAL]: { key: 'normal', icon: '✓', word: 'Normal' },
  [LEVEL.WARNING]: { key: 'warning', icon: '⚠', word: 'Vigilance' },
  [LEVEL.CRITICAL]: { key: 'critical', icon: '✕', word: 'Critique' },
};

export function thresholdText(def) {
  const part = (r) => (r.above !== undefined && r.below !== undefined ? `< ${r.below} ou > ${r.above}` : r.above !== undefined ? `> ${r.above}` : `< ${r.below}`);
  return `Vigilance ${part(def.warn)} · Critique ${part(def.crit)}`;
}
