// Data store: latest reading + fixed-size ring buffers per sensor.
import { SENSORS } from '../config/sensors.js';

export function createStore(capacity = 600) {
  const series = Object.fromEntries(SENSORS.map((s) => [s.id, []]));
  const times = [];
  let latest = null;

  return {
    push(reading) {
      latest = reading;
      times.push(reading.museumTime);
      if (times.length > capacity) times.shift();
      for (const s of SENSORS) {
        const arr = series[s.id];
        arr.push(reading.values[s.id]);
        if (arr.length > capacity) arr.shift();
      }
    },
    latest: () => latest,
    series: (id) => series[id],
    times: () => times,
  };
}
