// Node test harness for js/coords.js. Run: node test/coords.test.js
const fs = require("fs");
const path = require("path");

function load(rel) {
  const src = fs
    .readFileSync(path.join(__dirname, "..", rel), "utf8")
    .replace(/^\s*\.pragma\s+library\s*/, "");
  const names = [];
  const re = /^function\s+([A-Za-z0-9_]+)\s*\(/gm;
  let m;
  while ((m = re.exec(src)) !== null) names.push(m[1]);
  const factory = new Function(src + "\nreturn {" + names.map((n) => n + ": " + n).join(",") + "};");
  return factory();
}

const C = load("js/coords.js");

let pass = 0;
let fail = 0;

function ok(cond, label, extra) {
  if (cond) {
    pass++;
    console.log("  ok   " + label);
  } else {
    fail++;
    console.log("  FAIL " + label + (extra !== undefined ? "  -> " + JSON.stringify(extra) : ""));
  }
}

function near(a, b, eps) {
  return Math.abs(a - b) <= (eps === undefined ? 1e-6 : eps);
}

console.log("\n[formatting]");
const lat = 9.1283675;
const lon = 125.5392933;
ok(C.formatDms(lat, lon) === "9\u00B007'42.123\"N  125\u00B032'21.456\"E", "DMS 3 dp, padded", C.formatDms(lat, lon));
ok(C.formatDms(-33.8688, 151.2093) === "33\u00B052'07.680\"S  151\u00B012'33.480\"E", "southern / western hemispheres", C.formatDms(-33.8688, 151.2093));
ok(C.formatDms(9.9999999, -0.0000001).indexOf("10\u00B000'00.000\"N") === 0, "seconds carry into degrees", C.formatDms(9.9999999, -0.0000001));
ok(C.formatDms(0, 0) === "0\u00B000'00.000\"N  0\u00B000'00.000\"E", "origin", C.formatDms(0, 0));
ok(C.formatDD(9.1283675) === "9.1283675", "DD 7 decimals", C.formatDD(9.1283675));
ok(C.formatDD(9.128367512) === "9.1283675", "DD rounds to 7 decimals", C.formatDD(9.128367512));
ok(C.formatDD2(lat, lon) === "9.1283675, 125.5392933", "DD pair", C.formatDD2(lat, lon));

console.log("\n[grid formatting]");
ok(C.formatCoord(513204.567) === "513,204.567", "thousands separator", C.formatCoord(513204.567));
ok(C.formatCoord(1234567.891) === "1,234,567.891", "millions", C.formatCoord(1234567.891));
ok(C.formatCoord(-1234.5) === "-1,234.500", "negative, 3 decimals", C.formatCoord(-1234.5));
ok(C.formatCoord(0) === "0.000", "zero", C.formatCoord(0));
ok(C.formatGrid(513204.567, 1007845.003) === "E 513,204.567   N 1,007,845.003", "grid line", C.formatGrid(513204.567, 1007845.003));

console.log("\n[CRS codes]");
ok(C.ptmZone(125.5392933) === 5, "PTM zone from longitude (125.54 -> 5)", C.ptmZone(125.5392933));
ok(C.ptmZone(121.05) === 3, "PTM zone 3 for 121.05", C.ptmZone(121.05));
ok(C.ptmZone(116) === 1, "PTM western edge", C.ptmZone(116));
ok(C.ptmZone(126) === 5, "PTM eastern edge", C.ptmZone(126));
ok(C.ptmZone(115.9) === 0, "outside PTM coverage (west)", C.ptmZone(115.9));
ok(C.ptmZone(126.1) === 0, "outside PTM coverage (east)", C.ptmZone(126.1));
ok(C.ptmEpsg(125.54) === 3125, "PTM EPSG 3125", C.ptmEpsg(125.54));
ok(C.ptmEpsg(121.05) === 3123, "PTM EPSG 3123", C.ptmEpsg(121.05));
ok(C.ptmEpsg(100) === 0, "no PTM EPSG outside coverage", C.ptmEpsg(100));
ok(C.utmZone(125.539) === 51, "UTM zone 51 for 125.5 E", C.utmZone(125.539));
ok(C.utmZone(-0.5) === 30, "UTM zone west of Greenwich", C.utmZone(-0.5));
ok(C.utmEpsg(125.539, 9.1) === 32651, "UTM 51N EPSG", C.utmEpsg(125.539, 9.1));
ok(C.utmEpsg(125.539, -9.1) === 32751, "UTM 51S EPSG", C.utmEpsg(125.539, -9.1));
ok(C.utmLabel(125.539, 9.1) === "UTM 51N", "UTM label", C.utmLabel(125.539, 9.1));

console.log("\n[geodesy]");
ok(near(C.distanceMeters(0, 0, 1, 0), 111194.9, 50), "1 degree of latitude ~111.2 km", C.distanceMeters(0, 0, 1, 0));
ok(near(C.distanceMeters(9.1283675, 125.5392933, 9.1283675, 125.5392933), 0, 1e-6), "zero distance", C.distanceMeters(9.1, 125.5, 9.1, 125.5));
const dLat = C.distanceMeters(9, 125, 9.001, 125);
ok(near(dLat, 111.2, 1.5), "~111 m for 0.001 deg latitude", dLat);
ok(near(C.bearingDeg(0, 0, 1, 0), 0, 0.01), "bearing due north = 0", C.bearingDeg(0, 0, 1, 0));
ok(near(C.bearingDeg(0, 0, 0, 1), 90, 0.01), "bearing due east = 90", C.bearingDeg(0, 0, 0, 1));
ok(near(C.bearingDeg(0, 0, -1, 0), 180, 0.01), "bearing due south = 180", C.bearingDeg(0, 0, -1, 0));
ok(near(C.bearingDeg(0, 0, 0, -1), 270, 0.01), "bearing due west = 270", C.bearingDeg(0, 0, 0, -1));
ok(C.formatDistance(450.23) === "450.2 m", "distance metres", C.formatDistance(450.23));
ok(C.formatDistance(1234.567) === "1.235 km", "distance km", C.formatDistance(1234.567));
ok(C.formatBearing(45.678) === "45.7\u00B0", "bearing 1 decimal", C.formatBearing(45.678));
ok(C.formatBearing(359.96) === "360.0\u00B0", "bearing wraps display safely", C.formatBearing(359.96));

console.log("\n" + pass + " passed, " + fail + " failed\n");
process.exit(fail > 0 ? 1 : 0);
