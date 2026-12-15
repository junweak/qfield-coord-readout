.pragma library

// ---------------------------------------------------------------------------
// Coordinate formatting and projection helpers for Coord Readout.
//
// Pure functions only (no QML types) so the Node harness can evaluate this
// file directly. Formatting follows the house convention:
//   DD    7 decimals
//   DMS   seconds 3 decimals
//   Grid  easting/northing 3 decimals, thousands separated
// ---------------------------------------------------------------------------

function pad2(n) {
    return n < 10 ? "0" + n : String(n);
}

// Latitude: N/S, longitude: E/W. Seconds carry into minutes/degrees.
function dmsParts(value, isLat) {
    var hemi = isLat ? (value < 0 ? "S" : "N") : (value < 0 ? "W" : "E");
    var a = Math.abs(value);
    var deg = Math.floor(a);
    var minFull = (a - deg) * 60;
    var min = Math.floor(minFull);
    var sec = Math.round((minFull - min) * 60 * 1000) / 1000;
    if (sec >= 60) {
        sec -= 60;
        min += 1;
    }
    if (min >= 60) {
        min -= 60;
        deg += 1;
    }
    return { deg: deg, min: min, sec: sec, hemi: hemi };
}

function formatDmsPart(value, isLat) {
    var p = dmsParts(value, isLat);
    var secText = p.sec.toFixed(3);
    var dot = secText.indexOf(".");
    var secInt = secText.substring(0, dot);
    if (secInt.length < 2) secInt = "0" + secInt;
    return p.deg + "\u00B0" + pad2(p.min) + "'" + secInt + secText.substring(dot) + '"' + p.hemi;
}

function formatDms(lat, lon) {
    return formatDmsPart(lat, true) + "  " + formatDmsPart(lon, false);
}

function formatDD(value) {
    return Number(value).toFixed(7);
}

function formatDD2(lat, lon) {
    return formatDD(lat) + ", " + formatDD(lon);
}

// 1234567.891 -> "1,234,567.891"
function formatCoord(value) {
    var neg = value < 0;
    var s = Math.abs(value).toFixed(3);
    var dot = s.indexOf(".");
    var ip = s.substring(0, dot);
    var fp = s.substring(dot);
    var grouped = "";
    while (ip.length > 3) {
        grouped = "," + ip.substring(ip.length - 3) + grouped;
        ip = ip.substring(0, ip.length - 3);
    }
    grouped = ip + grouped;
    return (neg ? "-" : "") + grouped + fp;
}

function formatGrid(easting, northing) {
    return "E " + formatCoord(easting) + "   N " + formatCoord(northing);
}

// PRS92 PTM zones 1..5, central meridians 117/119/121/123/125 E, 2 degree bands.
// Returns 0 outside 116..126 E (not covered by a PTM zone).
function ptmZone(lon) {
    if (!(lon >= 116 && lon <= 126)) return 0;
    var z = Math.floor((lon - 116) / 2) + 1;
    if (z < 1) z = 1;
    if (z > 5) z = 5;
    return z;
}

function utmZone(lon) {
    var z = Math.floor((lon + 180) / 6) + 1;
    if (z < 1) z = 1;
    if (z > 60) z = 60;
    return z;
}

// EPSG code for the UTM zone covering lon at the given hemisphere.
function utmEpsg(lon, lat) {
    return (lat >= 0 ? 32600 : 32700) + utmZone(lon);
}

function utmLabel(lon, lat) {
    return "UTM " + utmZone(lon) + (lat >= 0 ? "N" : "S");
}

// EPSG code for a PRS92 PTM zone, 0 when outside coverage.
function ptmEpsg(lon) {
    var z = ptmZone(lon);
    return z > 0 ? 3120 + z : 0;
}

// --- geodesic helpers (spherical, good to ~0.3 %: plenty for a readout) ----

var EARTH_R = 6371008.8;

function toRad(d) {
    return d * Math.PI / 180;
}

function toDeg(r) {
    return r * 180 / Math.PI;
}

function distanceMeters(lat1, lon1, lat2, lon2) {
    var dLat = toRad(lat2 - lat1);
    var dLon = toRad(lon2 - lon1);
    var a = Math.sin(dLat / 2) * Math.sin(dLat / 2)
          + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return 2 * EARTH_R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

// Bearing from point 1 to point 2, degrees clockwise from true north.
function bearingDeg(lat1, lon1, lat2, lon2) {
    var p1 = toRad(lat1);
    var p2 = toRad(lat2);
    var dl = toRad(lon2 - lon1);
    var y = Math.sin(dl) * Math.cos(p2);
    var x = Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl);
    var b = toDeg(Math.atan2(y, x));
    return (b + 360) % 360;
}

function formatDistance(m) {
    if (m < 1000) return m.toFixed(1) + " m";
    return (m / 1000).toFixed(3) + " km";
}

function formatBearing(b) {
    return b.toFixed(1) + "\u00B0";
}
