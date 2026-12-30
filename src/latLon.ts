import LatLon from 'geodesy/latlon-ellipsoidal-vincenty.js';

/*
 * Importing geodesy assigns `toRadians` and `toDegrees` to `Number.prototype`,
 * which makes them enumerable on every number in the process. The metrics
 * client's `Summary.observe(value)` runs `for...in` over that bare number as if
 * it were a labels object, and throws `Added label "toRadians" is not included
 * in initial labelset`. Its default event loop utilization collector does this
 * from a timer 100ms after startup, where the throw is uncaught and fatal.
 *
 * Redefined rather than deleted, because geodesy calls both itself. Import
 * LatLon from here and never from geodesy, so the two cannot come apart.
 */
for (const name of ['toRadians', 'toDegrees']) {
  if (Object.hasOwn(Number.prototype, name)) {
    Object.defineProperty(Number.prototype, name, {enumerable: false});
  }
}

export default LatLon;
