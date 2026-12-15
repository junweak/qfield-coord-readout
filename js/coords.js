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

// ---------------------------------------------------------------------------
// Angle / bearing formatting
// ---------------------------------------------------------------------------

// Unsigned DMS with seconds at 3 decimals, zero-padded, degrees not padded.
function formatAngleDms(deg) {
    var p = dmsParts(Math.abs(Number(deg)), true);
    var secText = p.sec.toFixed(3);
    var dot = secText.indexOf(".");
    var secInt = secText.substring(0, dot);
    if (secInt.length < 2) secInt = "0" + secInt;
    return p.deg + "\u00B0" + pad2(p.min) + "'" + secInt + secText.substring(dot) + '"';
}

// Signed convergence: '+' or '-' then unsigned DMS. Tiny negatives that
// round to zero seconds are shown as '+'.
function formatConvergenceSigned(deg) {
    var v = Number(deg);
    if (!isFinite(v)) return "";
    var text = formatAngleDms(Math.abs(v));
    var sign = "+";
    if (v < 0 && text !== formatAngleDms(0)) sign = "-";
    return sign + text;
}

// Azimuth normalised into [0, 360) then formatted as unsigned DMS.
function formatAzimuthDms(deg) {
    var v = Number(deg);
    if (!isFinite(v)) return "";
    var a = ((v % 360) + 360) % 360;
    if (a >= 360) a = 0;
    return formatAngleDms(a);
}

// Survey quadrant bearing from azimuth: N/S theta E/W, theta in DMS.
function formatQuadrantBearing(deg) {
    var v = Number(deg);
    if (!isFinite(v)) return "";
    var az = ((v % 360) + 360) % 360;
    if (az >= 360) az = 0;
    if (az < 90) return "N " + formatAngleDms(az) + " E";
    if (az < 180) return "S " + formatAngleDms(180 - az) + " E";
    if (az < 270) return "S " + formatAngleDms(az - 180) + " W";
    return "N " + formatAngleDms(360 - az) + " W";
}

function formatDistance3(m) {
    var v = Number(m);
    if (v < 1000) return v.toFixed(3) + " m";
    return (v / 1000).toFixed(3) + " km";
}

function formatScaleFactor(k) {
    return Number(k).toFixed(6);
}

// ---------------------------------------------------------------------------
// Coordinate parsing
// ---------------------------------------------------------------------------

// Internal: parse one DMS/DD entry, returning { value, hemi } or null.
// hemi is the upper-case hemisphere letter (N/S/E/W) or null; when present it
// determines the sign (S/W negative, N/E positive).
function parseDmsInfo(text) {
    if (text === null || text === undefined) return null;
    var s = String(text).trim();
    if (!s) return null;

    var letters = s.match(/[A-Za-z]/g);
    var hemi = null;
    if (letters) {
        if (letters.length > 1) return null;
        var ch = letters[0].toUpperCase();
        if (ch !== "N" && ch !== "S" && ch !== "E" && ch !== "W") return null;
        var idx = s.search(/[A-Za-z]/);
        if (idx !== 0 && idx !== s.length - 1) return null;
        hemi = ch;
        if (idx === 0) s = s.substring(1).trim();
        else s = s.substring(0, s.length - 1).trim();
        if (!s) return null;
    }

    // Degree / minute / second symbols and colons act as separators.
    s = s.replace(/[\u00B0\u00BA\u2032\u2033':"]/g, " ").trim();
    if (!s) return null;
    var tokens = s.split(/\s+/);
    if (tokens.length < 1 || tokens.length > 3) return null;

    var numRe = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/;
    var nums = [];
    for (var i = 0; i < tokens.length; i++) {
        if (!numRe.test(tokens[i])) return null;
        var v = parseFloat(tokens[i]);
        if (!isFinite(v)) return null;
        nums.push(v);
    }
    // Minutes / seconds must not be negative.
    if (nums.length >= 2 && nums[1] < 0) return null;
    if (nums.length === 3 && nums[2] < 0) return null;

    var deg = Math.abs(nums[0]);
    var min = nums.length >= 2 ? nums[1] : 0;
    var sec = nums.length === 3 ? nums[2] : 0;
    var neg = hemi ? (hemi === "S" || hemi === "W") : (nums[0] < 0);
    var value = deg + min / 60 + sec / 3600;
    if (neg) value = -value;
    if (value === 0) value = 0;
    return { value: value, hemi: hemi };
}

function parseDms(text) {
    var info = parseDmsInfo(text);
    return info ? info.value : null;
}

// Internal: validate a lat/lon pair of entry strings.
function parseLatLonPair(leftText, rightText) {
    var latInfo = parseDmsInfo(leftText);
    var lonInfo = parseDmsInfo(rightText);
    if (!latInfo || !lonInfo) return null;
    if (latInfo.hemi && latInfo.hemi !== "N" && latInfo.hemi !== "S") return null;
    if (lonInfo.hemi && lonInfo.hemi !== "E" && lonInfo.hemi !== "W") return null;
    var lat = latInfo.value;
    var lon = lonInfo.value;
    if (!isFinite(lat) || !isFinite(lon)) return null;
    if (lat < -90 || lat > 90) return null;
    if (lon < -180 || lon > 180) return null;
    return { lat: lat, lon: lon };
}

// Latitude first, longitude second. Separated by comma and/or whitespace.
function parseLatLon(text) {
    if (text === null || text === undefined) return null;
    var s = String(text).trim();
    if (!s) return null;

    if (s.indexOf(",") >= 0) {
        var parts = s.split(",");
        if (parts.length !== 2) return null;
        var left = parts[0].trim();
        var right = parts[1].trim();
        if (!left || !right) return null;
        return parseLatLonPair(left, right);
    }

    // No comma: try every whitespace boundary as the split point.
    for (var i = 1; i < s.length; i++) {
        var ch = s.charAt(i);
        var prev = s.charAt(i - 1);
        if (!/\s/.test(ch) || /\s/.test(prev)) continue;
        var a = s.substring(0, i).trim();
        var b = s.substring(i).trim();
        if (!a || !b) continue;
        var res = parseLatLonPair(a, b);
        if (res) return res;
    }
    return null;
}

// Grid pair: returns { easting, northing } or null.
// Labels E/N are honoured wherever they appear before a number; unlabeled
// pairs are easting first, northing second. Thousands separators stripped.
function parseGridPair(text) {
    if (text === null || text === undefined) return null;
    var s = String(text).trim();
    if (!s) return null;

    if (/[ENen]/.test(s)) {
        if (/[A-Za-z]/.test(s.replace(/[ENen]/g, ""))) return null;
        var re = /([ENen])\s*[:=]?\s*([+-]?(?:\d[\d,]*(?:\.\d+)?|\.\d+))/g;
        var pairs = [];
        var m;
        while ((m = re.exec(s)) !== null) {
            if (pairs.length >= 2) return null;
            var num = parseFloat(m[2].replace(/,/g, ""));
            if (!isFinite(num)) return null;
            pairs.push({ label: m[1].toUpperCase(), value: num });
        }
        if (pairs.length !== 2) return null;
        if (pairs[0].label === pairs[1].label) return null;
        var leftover = s.replace(re, " ");
        if (!/^[\s,;:=\-]*$/.test(leftover)) return null;
        var easting = null;
        var northing = null;
        for (var i = 0; i < pairs.length; i++) {
            if (pairs[i].label === "E") easting = pairs[i].value;
            else northing = pairs[i].value;
        }
        if (easting === null || northing === null) return null;
        return { easting: easting, northing: northing };
    }

    // Unlabeled: no letters allowed, only numeric / separator characters.
    if (!/^[\s\d,.\-+]+$/.test(s)) return null;
    var matches = s.match(/[+-]?\d[\d,]*(?:\.\d+)?/g);
    if (!matches || matches.length !== 2) return null;
    var e = parseFloat(matches[0].replace(/,/g, ""));
    var n = parseFloat(matches[1].replace(/,/g, ""));
    if (!isFinite(e) || !isFinite(n)) return null;
    return { easting: e, northing: n };
}

// ---------------------------------------------------------------------------
// Transverse Mercator projection (Redfearn series through omega^5 / omega^6)
// ---------------------------------------------------------------------------

var ELLIPSOIDS = {
    wgs84: { a: 6378137, invF: 298.257223563 },
    clrk66: { a: 6378206.4, invF: 294.978698213898 }
};

function ellipsoid(name) {
    if (typeof name !== "string") return null;
    var key = name.toLowerCase();
    return ELLIPSOIDS[key] || null;
}

function ellipsoidE2(ell) {
    var f = 1 / ell.invF;
    return f * (2 - f);
}

// lat/lon/centralMeridian in degrees. False easting 500000, false northing 0.
function tmProject(latDeg, lonDeg, centralMeridianDeg, k0, ellipsoidName) {
    var ell = ellipsoid(ellipsoidName);
    if (!ell) return null;
    if (!isFinite(latDeg) || !isFinite(lonDeg) || !isFinite(centralMeridianDeg) || !isFinite(k0)) return null;

    var a = ell.a;
    var e2 = ellipsoidE2(ell);
    var ep2 = e2 / (1 - e2);
    var e4 = e2 * e2;
    var e6 = e4 * e2;

    var phi = latDeg * Math.PI / 180;
    var w = (lonDeg - centralMeridianDeg) * Math.PI / 180;
    var sinPhi = Math.sin(phi);
    var cosPhi = Math.cos(phi);
    var tanPhi = Math.tan(phi);

    var M = a * ((1 - e2 / 4 - 3 * e4 / 64 - 5 * e6 / 256) * phi
        - (3 * e2 / 8 + 3 * e4 / 32 + 45 * e6 / 1024) * Math.sin(2 * phi)
        + (15 * e4 / 256 + 45 * e6 / 1024) * Math.sin(4 * phi)
        - (35 * e6 / 3072) * Math.sin(6 * phi));

    var nu = a / Math.sqrt(1 - e2 * sinPhi * sinPhi);
    var eta2 = ep2 * cosPhi * cosPhi;
    var c = w * cosPhi;
    var c2 = c * c;
    var c3 = c2 * c;
    var c4 = c2 * c2;
    var c5 = c4 * c;
    var c6 = c4 * c2;
    var t2 = tanPhi * tanPhi;
    var t4 = t2 * t2;

    var E = k0 * nu * (c
        + c3 / 6 * (1 - t2 + eta2)
        + c5 / 120 * (5 - 18 * t2 + t4 + 14 * eta2 - 58 * t2 * eta2)) + 500000;

    var N = k0 * (M + nu * tanPhi * (c2 / 2
        + c4 / 24 * (5 - t2 + 9 * eta2 + 4 * eta2 * eta2)
        + c6 / 720 * (61 - 58 * t2 + t4 + 270 * eta2 - 330 * t2 * eta2)));

    if (!isFinite(E) || !isFinite(N)) return null;
    return { easting: E, northing: N };
}

// Grid convergence in degrees, positive when grid north lies east of true north.
// Relation: true azimuth = grid azimuth + convergence.
function convergenceDeg(latDeg, lonDeg, centralMeridianDeg, k0, ellipsoidName) {
    if (!isFinite(latDeg) || !isFinite(lonDeg)) return null;
    var dPhi = 1e-6;
    var p1 = tmProject(latDeg, lonDeg, centralMeridianDeg, k0, ellipsoidName);
    var p2 = tmProject(latDeg + dPhi, lonDeg, centralMeridianDeg, k0, ellipsoidName);
    if (!p1 || !p2) return null;
    var dE = p2.easting - p1.easting;
    var dN = p2.northing - p1.northing;
    if (dE === 0 && dN === 0) return null;
    var g = -Math.atan2(dE, dN) * 180 / Math.PI;
    g = ((g % 360) + 360) % 360;
    if (g > 180) g -= 360;
    return g;
}

// Point scale factor, computed numerically from the projection.
function scaleFactor(latDeg, lonDeg, centralMeridianDeg, k0, ellipsoidName) {
    var ell = ellipsoid(ellipsoidName);
    if (!ell) return null;
    if (!isFinite(latDeg) || !isFinite(lonDeg) || !isFinite(centralMeridianDeg) || !isFinite(k0)) return null;
    var dPhi = 1e-6;
    var p1 = tmProject(latDeg, lonDeg, centralMeridianDeg, k0, ellipsoidName);
    var p2 = tmProject(latDeg + dPhi, lonDeg, centralMeridianDeg, k0, ellipsoidName);
    if (!p1 || !p2) return null;
    var e2 = ellipsoidE2(ell);
    var sinPhi = Math.sin(latDeg * Math.PI / 180);
    var denom = 1 - e2 * sinPhi * sinPhi;
    var rMeridian = ell.a * (1 - e2) / (denom * Math.sqrt(denom));
    var ground = rMeridian * dPhi * Math.PI / 180;
    var dE = p2.easting - p1.easting;
    var dN = p2.northing - p1.northing;
    var k = Math.sqrt(dE * dE + dN * dN) / ground;
    if (!isFinite(k)) return null;
    return k;
}

function utmConvergenceScale(latDeg, lonDeg) {
    if (!isFinite(latDeg) || !isFinite(lonDeg)) return null;
    var zone = utmZone(lonDeg);
    var cm = 6 * zone - 183;
    var k0 = 0.9996;
    var gamma = convergenceDeg(latDeg, lonDeg, cm, k0, "wgs84");
    var k = scaleFactor(latDeg, lonDeg, cm, k0, "wgs84");
    if (gamma === null || k === null) return null;
    return { gamma: gamma, k: k, zone: zone, cm: cm, epsg: utmEpsg(lonDeg, latDeg) };
}

function ptmConvergenceScale(latDeg, lonDeg) {
    if (!isFinite(latDeg) || !isFinite(lonDeg)) return null;
    var zone = ptmZone(lonDeg);
    if (zone === 0) return null;
    var cm = 117 + 2 * (zone - 1);
    var k0 = 0.99995;
    var gamma = convergenceDeg(latDeg, lonDeg, cm, k0, "clrk66");
    var k = scaleFactor(latDeg, lonDeg, cm, k0, "clrk66");
    if (gamma === null || k === null) return null;
    return { gamma: gamma, k: k, zone: zone, cm: cm, epsg: 3120 + zone };
}
