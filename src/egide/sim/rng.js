// Seeded random generator (mulberry32) so every rehearsal behaves the same.
export function createRng(seed = 2046) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  // Standard normal sample (Box–Muller).
  const gaussian = () => {
    let u = 0;
    while (u === 0) u = next();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * next());
  };
  // Poisson sample (Knuth) for small rates.
  const poisson = (lambda) => {
    const L = Math.exp(-lambda);
    let k = 0;
    let p = 1;
    do { k += 1; p *= next(); } while (p > L);
    return k - 1;
  };
  return { next, gaussian, poisson, range: (lo, hi) => lo + (hi - lo) * next() };
}

// Ornstein–Uhlenbeck process: smooth, mean-reverting noise.
export function ou(x, mean, theta, sigma, rng, dt = 1) {
  return x + theta * (mean - x) * dt + sigma * Math.sqrt(dt) * rng.gaussian();
}

// First-order lag towards a goal with time constant tau (seconds).
export function lag(x, goal, tau, dt = 1) {
  return x + (goal - x) * (dt / tau);
}
