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

console.log("\n[angle formatting]");
const angle10 = 125 + 32 / 60 + 10 / 3600;
ok(C.formatAngleDms(angle10) === "125\u00B032'10.000\"", "unsigned DMS 3 dp", C.formatAngleDms(angle10));
ok(C.formatAngleDms(125.536) === "125\u00B032'09.600\"", "125.536 is 125d32m09.600s", C.formatAngleDms(125.536));
ok(C.formatAngleDms(5 + 3 / 60 + 4 / 3600) === "5\u00B003'04.000\"", "minutes/seconds padded, degrees not", C.formatAngleDms(5 + 3 / 60 + 4 / 3600));
ok(C.formatAngleDms(9.9999999) === "10\u00B000'00.000\"", "seconds carry into degrees", C.formatAngleDms(9.9999999));
ok(C.formatAngleDms(359.9999999) === "360\u00B000'00.000\"", "carry to 360 accepted", C.formatAngleDms(359.9999999));
ok(C.formatAngleDms(0) === "0\u00B000'00.000\"", "angle zero", C.formatAngleDms(0));
ok(C.formatAngleDms(45.5) === "45\u00B030'00.000\"", "angle 45.5", C.formatAngleDms(45.5));

console.log("\n[convergence formatting]");
ok(C.formatConvergenceSigned(12.345 / 3600) === "+0\u00B000'12.345\"", "positive sign", C.formatConvergenceSigned(12.345 / 3600));
ok(C.formatConvergenceSigned(-12.345 / 3600) === "-0\u00B000'12.345\"", "negative sign", C.formatConvergenceSigned(-12.345 / 3600));
ok(C.formatConvergenceSigned(0) === "+0\u00B000'00.000\"", "zero gets +", C.formatConvergenceSigned(0));
ok(C.formatConvergenceSigned(-0) === "+0\u00B000'00.000\"", "-0 gets +", C.formatConvergenceSigned(-0));
ok(C.formatConvergenceSigned(-1e-12) === "+0\u00B000'00.000\"", "tiny negative normalised to +", C.formatConvergenceSigned(-1e-12));
ok(C.formatConvergenceSigned(1.5) === "+1\u00B030'00.000\"", "positive degrees", C.formatConvergenceSigned(1.5));
ok(C.formatConvergenceSigned(-1.5) === "-1\u00B030'00.000\"", "negative degrees", C.formatConvergenceSigned(-1.5));
ok(C.formatConvergenceSigned(0.08555973076) === "+0\u00B005'08.015\"", "PTM convergence readout", C.formatConvergenceSigned(0.08555973076));

console.log("\n[azimuth formatting]");
ok(C.formatAzimuthDms(125 + 32 / 60 + 21.456 / 3600) === "125\u00B032'21.456\"", "azimuth DMS", C.formatAzimuthDms(125 + 32 / 60 + 21.456 / 3600));
ok(C.formatAzimuthDms(-10) === "350\u00B000'00.000\"", "negative azimuth wraps", C.formatAzimuthDms(-10));
ok(C.formatAzimuthDms(370) === "10\u00B000'00.000\"", "azimuth over 360 wraps", C.formatAzimuthDms(370));
ok(C.formatAzimuthDms(-370) === "350\u00B000'00.000\"", "negative over-360 wraps", C.formatAzimuthDms(-370));
ok(C.formatAzimuthDms(360) === "0\u00B000'00.000\"", "360 -> 0", C.formatAzimuthDms(360));
ok(C.formatAzimuthDms(-0.5) === "359\u00B030'00.000\"", "small negative wraps", C.formatAzimuthDms(-0.5));
ok(C.formatAzimuthDms(720.25) === "0\u00B015'00.000\"", "multiple turns wrap", C.formatAzimuthDms(720.25));

console.log("\n[quadrant bearings]");
const azQ2 = 180 - (54 + 27 / 60 + 50 / 3600);
ok(C.formatQuadrantBearing(azQ2) === "S 54\u00B027'50.000\" E", "Q2 bearing (SE)", C.formatQuadrantBearing(azQ2));
ok(C.formatQuadrantBearing(125.5322) === "S 54\u00B028'04.080\" E", "Q2 bearing from decimal azimuth", C.formatQuadrantBearing(125.5322));
ok(C.formatQuadrantBearing(30.5) === "N 30\u00B030'00.000\" E", "Q1 bearing (NE)", C.formatQuadrantBearing(30.5));
ok(C.formatQuadrantBearing(0) === "N 0\u00B000'00.000\" E", "bearing at 0", C.formatQuadrantBearing(0));
ok(C.formatQuadrantBearing(90) === "S 90\u00B000'00.000\" E", "bearing at 90", C.formatQuadrantBearing(90));
ok(C.formatQuadrantBearing(179.5) === "S 0\u00B030'00.000\" E", "bearing near 180 (SE)", C.formatQuadrantBearing(179.5));
ok(C.formatQuadrantBearing(180) === "S 0\u00B000'00.000\" W", "bearing at 180", C.formatQuadrantBearing(180));
ok(C.formatQuadrantBearing(210.25) === "S 30\u00B015'00.000\" W", "Q3 bearing (SW)", C.formatQuadrantBearing(210.25));
ok(C.formatQuadrantBearing(270) === "N 90\u00B000'00.000\" W", "bearing at 270", C.formatQuadrantBearing(270));
ok(C.formatQuadrantBearing(300.5) === "N 59\u00B030'00.000\" W", "Q4 bearing (NW)", C.formatQuadrantBearing(300.5));
ok(C.formatQuadrantBearing(359.5) === "N 0\u00B030'00.000\" W", "bearing near 360", C.formatQuadrantBearing(359.5));
ok(C.formatQuadrantBearing(-30) === "N 30\u00B000'00.000\" W", "negative azimuth normalised", C.formatQuadrantBearing(-30));
ok(C.formatQuadrantBearing(390) === "N 30\u00B000'00.000\" E", "azimuth over 360 normalised", C.formatQuadrantBearing(390));
ok(C.formatQuadrantBearing(5 + 3 / 60 + 4 / 3600) === "N 5\u00B003'04.000\" E", "bearing paddings", C.formatQuadrantBearing(5 + 3 / 60 + 4 / 3600));

console.log("\n[distance3 and scale factor]");
ok(C.formatDistance3(123.456) === "123.456 m", "distance3 metres", C.formatDistance3(123.456));
ok(C.formatDistance3(0) === "0.000 m", "distance3 zero", C.formatDistance3(0));
ok(C.formatDistance3(999.999) === "999.999 m", "distance3 just under 1 km", C.formatDistance3(999.999));
ok(C.formatDistance3(1000) === "1.000 km", "distance3 exactly 1 km", C.formatDistance3(1000));
ok(C.formatDistance3(1234.567) === "1.235 km", "distance3 km rounding", C.formatDistance3(1234.567));
ok(C.formatDistance3(12345.678) === "12.346 km", "distance3 large km", C.formatDistance3(12345.678));
ok(C.formatScaleFactor(0.99995) === "0.999950", "scale factor 6 dp", C.formatScaleFactor(0.99995));
ok(C.formatScaleFactor(0.9996) === "0.999600", "scale factor trailing zeros", C.formatScaleFactor(0.9996));
ok(C.formatScaleFactor(1) === "1.000000", "scale factor one", C.formatScaleFactor(1));

console.log("\n[parseDms]");
ok(near(C.parseDms("9.1283675"), lat, 1e-12), "plain decimal", C.parseDms("9.1283675"));
ok(near(C.parseDms("-9.128"), -9.128, 1e-12), "negative plain decimal", C.parseDms("-9.128"));
ok(near(C.parseDms("9\u00B007'42.123\"N"), lat, 1e-9), "DMS suffix N", C.parseDms("9\u00B007'42.123\"N"));
ok(near(C.parseDms("n 9\u00B007'42.123\""), lat, 1e-9), "lowercase prefix n", C.parseDms("n 9\u00B007'42.123\""));
ok(near(C.parseDms("9\u00B007'42.123\"n"), lat, 1e-9), "lowercase suffix n", C.parseDms("9\u00B007'42.123\"n"));
ok(near(C.parseDms("9 07 42.123 N"), lat, 1e-9), "space-separated DMS with suffix N", C.parseDms("9 07 42.123 N"));
ok(near(C.parseDms("9:07:42.123 N"), lat, 1e-9), "colon-separated DMS", C.parseDms("9:07:42.123 N"));
ok(near(C.parseDms("9\u00B007'42.123\""), lat, 1e-9), "DMS without hemisphere", C.parseDms("9\u00B007'42.123\""));
ok(near(C.parseDms("9 07 42.123"), lat, 1e-9), "space-separated DMS without hemisphere", C.parseDms("9 07 42.123"));
ok(near(C.parseDms("33\u00B052'07.680\"S"), -33.8688, 1e-9), "southern DMS", C.parseDms("33\u00B052'07.680\"S"));
ok(near(C.parseDms("125\u00B032'21.456\"W"), -lon, 1e-7), "western DMS", C.parseDms("125\u00B032'21.456\"W"));
ok(near(C.parseDms("S 33.8688"), -33.8688, 1e-12), "prefix S decimal", C.parseDms("S 33.8688"));
ok(near(C.parseDms("W 125.5392933"), -lon, 1e-9), "prefix W decimal", C.parseDms("W 125.5392933"));
ok(near(C.parseDms("9 30"), 9.5, 1e-12), "two numbers -> deg + min", C.parseDms("9 30"));
ok(near(C.parseDms("9\u00B030'"), 9.5, 1e-12), "deg/min symbols", C.parseDms("9\u00B030'"));
ok(near(C.parseDms("9:30"), 9.5, 1e-12), "colon deg/min", C.parseDms("9:30"));
ok(near(C.parseDms("9.5\u00B0"), 9.5, 1e-12), "degree symbol only", C.parseDms("9.5\u00B0"));
ok(near(C.parseDms("-9\u00B007'42.123\"S"), -lat, 1e-9), "leading minus with S stays negative", C.parseDms("-9\u00B007'42.123\"S"));
ok(near(C.parseDms("-9 07 42.123"), -lat, 1e-9), "leading minus DMS", C.parseDms("-9 07 42.123"));
ok(C.parseDms("") === null, "empty -> null", C.parseDms(""));
ok(C.parseDms("   ") === null, "blank -> null", C.parseDms("   "));
ok(C.parseDms("abc") === null, "letters -> null", C.parseDms("abc"));
ok(C.parseDms("9 07 42 12") === null, "too many numbers -> null", C.parseDms("9 07 42 12"));
ok(C.parseDms("9..1") === null, "malformed number -> null", C.parseDms("9..1"));
ok(C.parseDms("9 07 42 X") === null, "unknown hemisphere -> null", C.parseDms("9 07 42 X"));
ok(C.parseDms("9 N 07 42") === null, "hemisphere in middle -> null", C.parseDms("9 N 07 42"));
ok(C.parseDms("9 -07 42") === null, "negative minutes -> null", C.parseDms("9 -07 42"));
ok(C.parseDms(null) === null, "null -> null", C.parseDms(null));
ok(C.parseDms(undefined) === null, "undefined -> null", C.parseDms(undefined));

function llNear(p, la, lo, eps) {
  const t = eps === undefined ? 1e-7 : eps;
  return !!p && near(p.lat, la, t) && near(p.lon, lo, t);
}
function gridNear(p, e, n, eps) {
  const t = eps === undefined ? 1e-9 : eps;
  return !!p && near(p.easting, e, t) && near(p.northing, n, t);
}

console.log("\n[parseLatLon]");
ok(llNear(C.parseLatLon("9.1283675, 125.5392933"), lat, lon, 1e-9), "decimal comma pair", C.parseLatLon("9.1283675, 125.5392933"));
ok(llNear(C.parseLatLon("9.1283675 125.5392933"), lat, lon, 1e-9), "decimal whitespace pair", C.parseLatLon("9.1283675 125.5392933"));
ok(llNear(C.parseLatLon("9\u00B007'42.123\"N 125\u00B032'21.456\"E"), lat, lon), "DMS suffix symbols, no comma", C.parseLatLon("9\u00B007'42.123\"N 125\u00B032'21.456\"E"));
ok(llNear(C.parseLatLon("N 9\u00B007'42.123\" E 125\u00B032'21.456\""), lat, lon), "hemisphere prefixes", C.parseLatLon("N 9\u00B007'42.123\" E 125\u00B032'21.456\""));
ok(llNear(C.parseLatLon("9 07 42.123 N, 125 32 21.456 E"), lat, lon), "space DMS with comma", C.parseLatLon("9 07 42.123 N, 125 32 21.456 E"));
ok(llNear(C.parseLatLon("9 07 42.123 N 125 32 21.456 E"), lat, lon), "space DMS without comma", C.parseLatLon("9 07 42.123 N 125 32 21.456 E"));
ok(llNear(C.parseLatLon("9:07:42.123 N, 125:32:21.456 E"), lat, lon), "colon DMS pair", C.parseLatLon("9:07:42.123 N, 125:32:21.456 E"));
ok(llNear(C.parseLatLon("S 33.8688, E 151.2093"), -33.8688, 151.2093, 1e-12), "S/E prefixes", C.parseLatLon("S 33.8688, E 151.2093"));
ok(llNear(C.parseLatLon("33\u00B052'07.680\"S 151\u00B012'33.480\"E"), -33.8688, 151.2093), "southern DMS pair", C.parseLatLon("33\u00B052'07.680\"S 151\u00B012'33.480\"E"));
ok(llNear(C.parseLatLon("S 9\u00B007'42.123\" E 125\u00B032'21.456\""), -lat, lon), "S prefix makes lat negative", C.parseLatLon("S 9\u00B007'42.123\" E 125\u00B032'21.456\""));
ok(llNear(C.parseLatLon("9.1283675 S, 125.5392933 W"), -lat, -lon), "suffix S/W", C.parseLatLon("9.1283675 S, 125.5392933 W"));
ok(llNear(C.parseLatLon("S -9.1283675, E -125.5392933"), -lat, lon), "hemisphere overrides numeric sign", C.parseLatLon("S -9.1283675, E -125.5392933"));
ok(llNear(C.parseLatLon("90, 180"), 90, 180, 1e-12), "upper bounds accepted", C.parseLatLon("90, 180"));
ok(llNear(C.parseLatLon("-90, -180"), -90, -180, 1e-12), "lower bounds accepted", C.parseLatLon("-90, -180"));
ok(C.parseLatLon("E 125.5392933, N 9.1283675") === null, "E first rejected", C.parseLatLon("E 125.5392933, N 9.1283675"));
ok(C.parseLatLon("125.5392933 E, 9.1283675 N") === null, "E suffix first rejected", C.parseLatLon("125.5392933 E, 9.1283675 N"));
ok(C.parseLatLon("9.1283675 N, 125.5392933 N") === null, "N hemisphere on longitude rejected", C.parseLatLon("9.1283675 N, 125.5392933 N"));
ok(C.parseLatLon("9.1283675, 125.5392933 N") === null, "N suffix on second entry rejected", C.parseLatLon("9.1283675, 125.5392933 N"));
ok(C.parseLatLon("91, 125") === null, "latitude > 90 rejected", C.parseLatLon("91, 125"));
ok(C.parseLatLon("-90.001, 125") === null, "latitude < -90 rejected", C.parseLatLon("-90.001, 125"));
ok(C.parseLatLon("9, 180.001") === null, "longitude > 180 rejected", C.parseLatLon("9, 180.001"));
ok(C.parseLatLon("9, -181") === null, "longitude < -180 rejected", C.parseLatLon("9, -181"));
ok(C.parseLatLon("125.5392933, 9.1283675") === null, "swapped / out-of-range lat rejected", C.parseLatLon("125.5392933, 9.1283675"));
ok(C.parseLatLon("") === null, "empty -> null", C.parseLatLon(""));
ok(C.parseLatLon("foo, bar") === null, "garbage -> null", C.parseLatLon("foo, bar"));
ok(C.parseLatLon("9.1283675") === null, "single value -> null", C.parseLatLon("9.1283675"));
ok(C.parseLatLon("9.1, 125.5, 130") === null, "three comma entries -> null", C.parseLatLon("9.1, 125.5, 130"));
ok(C.parseLatLon("9.1, 125.5, ") === null, "trailing comma -> null", C.parseLatLon("9.1, 125.5, "));
ok(C.parseLatLon(null) === null, "null -> null", C.parseLatLon(null));

console.log("\n[parseGridPair]");
ok(gridNear(C.parseGridPair("513204.567, 1007845.003"), 513204.567, 1007845.003), "decimal comma pair", C.parseGridPair("513204.567, 1007845.003"));
ok(gridNear(C.parseGridPair("513204.567 1007845.003"), 513204.567, 1007845.003), "decimal whitespace pair", C.parseGridPair("513204.567 1007845.003"));
ok(gridNear(C.parseGridPair("E 513204.567 N 1007845.003"), 513204.567, 1007845.003), "E/N labels prefix", C.parseGridPair("E 513204.567 N 1007845.003"));
ok(gridNear(C.parseGridPair("E 513204.567, N 1007845.003"), 513204.567, 1007845.003), "E/N labels with comma", C.parseGridPair("E 513204.567, N 1007845.003"));
ok(gridNear(C.parseGridPair("N 1007845.003 E 513204.567"), 513204.567, 1007845.003), "N...E label-aware swap", C.parseGridPair("N 1007845.003 E 513204.567"));
ok(gridNear(C.parseGridPair("513,204.567 1,007,845.003"), 513204.567, 1007845.003), "thousands separators", C.parseGridPair("513,204.567 1,007,845.003"));
ok(gridNear(C.parseGridPair("N 1,007,845.003 E 513,204.567"), 513204.567, 1007845.003), "swapped with thousands", C.parseGridPair("N 1,007,845.003 E 513,204.567"));
ok(gridNear(C.parseGridPair("e 513204.567 n 1007845.003"), 513204.567, 1007845.003), "lowercase labels", C.parseGridPair("e 513204.567 n 1007845.003"));
ok(gridNear(C.parseGridPair("-513204.567, -1007845.003"), -513204.567, -1007845.003), "negative grid values", C.parseGridPair("-513204.567, -1007845.003"));
ok(C.parseGridPair("") === null, "empty -> null", C.parseGridPair(""));
ok(C.parseGridPair("513204.567") === null, "one number -> null", C.parseGridPair("513204.567"));
ok(C.parseGridPair("513204.567 1007845.003 3") === null, "three numbers -> null", C.parseGridPair("513204.567 1007845.003 3"));
ok(C.parseGridPair("abc def") === null, "garbage -> null", C.parseGridPair("abc def"));
ok(C.parseGridPair("foo 123 456") === null, "letters mixed in -> null", C.parseGridPair("foo 123 456"));
ok(C.parseGridPair("E 513204.567") === null, "single label -> null", C.parseGridPair("E 513204.567"));
ok(C.parseGridPair("E 513204.567 E 1007845.003") === null, "duplicate label -> null", C.parseGridPair("E 513204.567 E 1007845.003"));
ok(C.parseGridPair("E 513204.567 N 1007845.003 42") === null, "extra number with labels -> null", C.parseGridPair("E 513204.567 N 1007845.003 42"));
ok(C.parseGridPair("NaN, 1007845.003") === null, "NaN -> null", C.parseGridPair("NaN, 1007845.003"));
ok(C.parseGridPair("Infinity 100") === null, "Infinity -> null", C.parseGridPair("Infinity 100"));
ok(C.parseGridPair(null) === null, "null -> null", C.parseGridPair(null));

console.log("\n[transverse mercator]");
ok(C.tmProject(9.1283675, 125.5392933, 125, 0.99995, "sphere") === null, "unknown ellipsoid -> null", C.tmProject(9.1283675, 125.5392933, 125, 0.99995, "sphere"));
ok(C.tmProject(NaN, 125.5392933, 125, 0.99995, "clrk66") === null, "NaN lat -> null", C.tmProject(NaN, 125.5392933, 125, 0.99995, "clrk66"));
ok(C.tmProject(9.1, Infinity, 125, 0.99995, "clrk66") === null, "Infinity lon -> null", C.tmProject(9.1, Infinity, 125, 0.99995, "clrk66"));
ok(C.tmProject(9.1, 125, 125, NaN, "clrk66") === null, "NaN k0 -> null", C.tmProject(9.1, 125, 125, NaN, "clrk66"));

const ptm5 = C.tmProject(9.1283675, 125.5392933, 125, 0.99995, "clrk66");
ok(!!ptm5, "PTM zone 5 projection returned", ptm5);
ok(ptm5 && near(ptm5.easting, 559277.1171, 0.01), "PTM5 easting matches PROJ", ptm5 && ptm5.easting);
ok(ptm5 && near(ptm5.northing, 1009378.1934, 0.01), "PTM5 northing matches PROJ", ptm5 && ptm5.northing);

const ptm3a = C.tmProject(10.0, 123.0, 121, 0.99995, "clrk66");
ok(ptm3a && near(ptm3a.easting, 719312.5362, 0.01), "PTM3 easting 2 deg from CM matches PROJ", ptm3a && ptm3a.easting);
ok(ptm3a && near(ptm3a.northing, 1106395.0043, 0.01), "PTM3 northing 2 deg from CM matches PROJ", ptm3a && ptm3a.northing);

const ptm3b = C.tmProject(9.5, 125.5, 121, 0.99995, "clrk66");
ok(ptm3b && near(ptm3b.easting, 994578.1254, 0.01), "PTM3 easting 4.5 deg from CM matches PROJ", ptm3b && ptm3b.easting);
ok(ptm3b && near(ptm3b.northing, 1053643.6797, 0.01), "PTM3 northing 4.5 deg from CM matches PROJ", ptm3b && ptm3b.northing);

const onCm = C.tmProject(10.0, 121.0, 121, 0.99995, "clrk66");
ok(onCm && near(onCm.easting, 500000, 1e-9), "easting is false easting on the CM", onCm && onCm.easting);

const utm51 = C.tmProject(9.1283675, 125.5392933, 123, 0.9996, "wgs84");
ok(utm51 && near(utm51.easting, 779092.1243, 0.01), "UTM 51N easting matches PROJ", utm51 && utm51.easting);
ok(utm51 && near(utm51.northing, 1010025.8203, 0.01), "UTM 51N northing matches PROJ", utm51 && utm51.northing);

const utm51s = C.tmProject(-9.1283675, 125.5392933, 123, 0.9996, "wgs84");
ok(utm51s && near(utm51s.northing, -1010025.8203, 0.01), "UTM 51S northing negative and matches PROJ", utm51s && utm51s.northing);

console.log("\n[convergence and scale factor]");
ok(near(C.convergenceDeg(14.6, 121, 121, 0.99995, "clrk66"), 0, 1e-9), "convergence zero on CM", C.convergenceDeg(14.6, 121, 121, 0.99995, "clrk66"));
const gamma3e = C.convergenceDeg(14.6, 121.05, 121, 0.99995, "clrk66");
const gamma3w = C.convergenceDeg(14.6, 120.95, 121, 0.99995, "clrk66");
ok(gamma3e > 0, "east of CM (north hemisphere) -> positive convergence", gamma3e);
ok(gamma3w < 0, "west of CM -> negative convergence", gamma3w);
ok(near(gamma3w, -gamma3e, 1e-9), "convergence symmetric about CM", gamma3w);
const gammaApprox = 0.05 * Math.sin(14.6 * Math.PI / 180);
ok(near(gamma3e, gammaApprox, 1e-4), "convergence near first-order (dlon*sin lat)", gamma3e);
ok(near(C.convergenceDeg(9.1283675, 125.5392933, 125, 0.99995, "clrk66"), 0.08555973, 1e-5), "PTM5 convergence matches PROJ", C.convergenceDeg(9.1283675, 125.5392933, 125, 0.99995, "clrk66"));
ok(near(C.convergenceDeg(9.1283675, 125.5392933, 123, 0.9996, "wgs84"), 0.40311348, 1e-5), "UTM 51N convergence matches PROJ", C.convergenceDeg(9.1283675, 125.5392933, 123, 0.9996, "wgs84"));
ok(near(C.convergenceDeg(-9.1283675, 125.5392933, 123, 0.9996, "wgs84"), -0.40311346, 1e-5), "southern hemisphere convergence sign flips", C.convergenceDeg(-9.1283675, 125.5392933, 123, 0.9996, "wgs84"));
ok(C.convergenceDeg(9.1, 125, 125, 0.9996, "sphere") === null, "convergence unknown ellipsoid -> null", C.convergenceDeg(9.1, 125, 125, 0.9996, "sphere"));

const kPtm5 = C.scaleFactor(9.1283675, 125.5392933, 125, 0.99995, "clrk66");
ok(near(kPtm5, 0.99999347, 1e-7), "PTM5 scale factor matches PROJ", kPtm5);
ok(kPtm5 >= 0.99995, "PTM scale factor >= k0", kPtm5);
const dLonRad5 = (125.5392933 - 125) * Math.PI / 180;
const kApprox5 = 0.99995 * (1 + Math.pow(dLonRad5 * Math.cos(9.1283675 * Math.PI / 180), 2) / 2);
ok(near(kPtm5, kApprox5, 2e-6), "scale factor near k0*(1 + (dlon*cos lat)^2/2)", kPtm5);
ok(near(C.scaleFactor(14.6, 121, 121, 0.99995, "clrk66"), 0.99995, 1e-8), "scale factor equals k0 on CM (PTM)", C.scaleFactor(14.6, 121, 121, 0.99995, "clrk66"));
ok(near(C.scaleFactor(9.1283675, 125.5392933, 123, 0.9996, "wgs84"), 1.00056404, 1e-7), "UTM 51N scale factor matches PROJ", C.scaleFactor(9.1283675, 125.5392933, 123, 0.9996, "wgs84"));
ok(near(C.scaleFactor(9.1, 123, 123, 0.9996, "wgs84"), 0.9996, 1e-8), "scale factor equals k0 on CM (UTM)", C.scaleFactor(9.1, 123, 123, 0.9996, "wgs84"));
ok(C.scaleFactor(9.1, 125, 125, 0.9996, "sphere") === null, "scale factor unknown ellipsoid -> null", C.scaleFactor(9.1, 125, 125, 0.9996, "sphere"));

console.log("\n[utm and ptm convergence/scale]");
const ucs = C.utmConvergenceScale(9.1283675, 125.5392933);
ok(!!ucs, "UTM convergence/scale result", ucs);
ok(ucs && ucs.zone === 51 && ucs.cm === 123 && ucs.epsg === 32651, "UTM zone 51N metadata", ucs);
ok(ucs && near(ucs.gamma, 0.40311348, 1e-5), "UTM gamma", ucs && ucs.gamma);
ok(ucs && near(ucs.k, 1.00056404, 1e-7), "UTM k", ucs && ucs.k);
ok(ucs && ucs.k >= 0.9996, "UTM k >= k0", ucs && ucs.k);
const ucsS = C.utmConvergenceScale(-9.1283675, 125.5392933);
ok(ucsS && ucsS.zone === 51 && ucsS.cm === 123 && ucsS.epsg === 32751, "UTM 51S metadata", ucsS);
ok(ucsS && near(ucsS.gamma, -0.40311346, 1e-5), "UTM 51S gamma negative", ucsS && ucsS.gamma);
ok(C.utmConvergenceScale(NaN, 125) === null, "UTM invalid input -> null", C.utmConvergenceScale(NaN, 125));

const pcs = C.ptmConvergenceScale(9.1283675, 125.5392933);
ok(!!pcs, "PTM convergence/scale result", pcs);
ok(pcs && pcs.zone === 5 && pcs.cm === 125 && pcs.epsg === 3125, "PTM zone 5 metadata", pcs);
ok(pcs && near(pcs.gamma, 0.08555973, 1e-5), "PTM gamma", pcs && pcs.gamma);
ok(pcs && near(pcs.k, 0.99999347, 1e-7), "PTM k", pcs && pcs.k);
ok(pcs && pcs.k >= 0.99995, "PTM k >= k0", pcs && pcs.k);
const pcsCm = C.ptmConvergenceScale(14.6, 121.0);
ok(pcsCm && pcsCm.zone === 3 && pcsCm.cm === 121 && pcsCm.epsg === 3123, "PTM zone 3 metadata on CM", pcsCm);
ok(pcsCm && near(pcsCm.gamma, 0, 1e-9), "PTM gamma zero on CM", pcsCm && pcsCm.gamma);
ok(pcsCm && near(pcsCm.k, 0.99995, 1e-8), "PTM k equals k0 on CM", pcsCm && pcsCm.k);
const pcsEdge = C.ptmConvergenceScale(14.6, 117.0);
ok(pcsEdge && pcsEdge.zone === 1 && pcsEdge.cm === 117 && pcsEdge.epsg === 3121, "PTM western edge zone 1 metadata", pcsEdge);
ok(C.ptmConvergenceScale(9.1283675, 115.9) === null, "PTM null west of coverage", C.ptmConvergenceScale(9.1283675, 115.9));
ok(C.ptmConvergenceScale(9.1283675, 126.1) === null, "PTM null east of coverage", C.ptmConvergenceScale(9.1283675, 126.1));
ok(C.ptmConvergenceScale(9.1283675, 100) === null, "PTM null far outside coverage", C.ptmConvergenceScale(9.1283675, 100));
ok(C.ptmConvergenceScale(NaN, 125) === null, "PTM invalid input -> null", C.ptmConvergenceScale(NaN, 125));

console.log("\n" + pass + " passed, " + fail + " failed\n");
process.exit(fail > 0 ? 1 : 0);
