import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import org.qfield.core 1.0
import "../js/coords.js" as Coords

// ---------------------------------------------------------------------------
// Coord Readout - coordinate panel
//
// Shows, in DMS (seconds 3 dp), DD (7 dp) and grid (3 dp), the coordinates of:
//   1. the live GNSS position ("My location")
//   2. a pin dropped at the current map centre ("Pin")
//
// For each point both datums are shown: WGS 84 and PRS 92 (geographic
// EPSG:4684 and PTM grid, zone picked from longitude). The dropped pin is
// also shown on the map as a session-only memory layer (never saved).
// ---------------------------------------------------------------------------

Rectangle {
    id: overlay

    anchors.fill: parent
    color: overlay.picking ? "transparent" : (overlay.darkTheme ? Qt.rgba(0, 0, 0, 0.35) : Qt.rgba(0, 0, 0, 0.5))
    visible: false
    z: 20000

    property var mainWindow: null
    property var mapCanvas: null

    property string statusText: ""

    // ---- theme (QField's own dark/light appearance, followed live) ----------
    property bool darkTheme: false

    readonly property color cardColor: darkTheme ? Qt.rgba(0.12, 0.13, 0.15, 0.92) : Qt.rgba(0.98, 0.98, 0.98, 0.90)
    readonly property color cardBorderColor: darkTheme ? Qt.rgba(1, 1, 1, 0.16) : Qt.rgba(0, 0, 0, 0.14)
    readonly property color panelColor: darkTheme ? Qt.rgba(1, 1, 1, 0.07) : Qt.rgba(1, 1, 1, 0.78)
    readonly property color panelBorderColor: darkTheme ? Qt.rgba(1, 1, 1, 0.12) : Qt.rgba(0, 0, 0, 0.10)
    readonly property color textColor: darkTheme ? "#F1F1F1" : "#222222"
    readonly property color secondaryTextColor: darkTheme ? "#C2C2C2" : "#555555"
    readonly property color mutedTextColor: darkTheme ? "#A6A6A6" : "#666666"
    readonly property color faintTextColor: darkTheme ? "#8C8C8C" : "#888888"

    // live GNSS
    property bool hasFix: false
    property double myLat: 0
    property double myLon: 0
    property double myAcc: -1
    property string myState: "GNSS off"
    property var myRows: []
    property string gnssInfo: ""
    property string gnssQuality: ""
    property bool myWarn: false
    readonly property double accuracyWarnMetres: 5.0
    readonly property int staleWarnSeconds: 30

    // pin at map centre
    property bool hasPin: false
    property double pinLat: 0
    property double pinLon: 0
    property var pinRows: []
    property string pinState: "No pin dropped"
    property string deltaText: ""
    property string pinStamp: ""

    // target / convert
    property bool hasTarget: false
    property double targetLat: 0
    property double targetLon: 0
    property var targetRows: []
    property string targetDeltaText: ""
    property string targetStamp: ""
    property bool crsTouched: false
    readonly property string targetLayerName: "COORD Target"

    // pin picking: target sits at the map centre, the map stays movable,
    // OK captures the centre
    property bool picking: false
    property double pinMarkerX: 0
    property double pinMarkerY: 0
    property string pendingCoords: ""
    property string pendingDeltaText: ""

    // ---------------------------------------------------------------- helpers

    function toast(message) {
        try {
            iface.mainWindow().displayToast(String(message));
        } catch (e) {
            console.log("Coord readout: " + message);
        }
    }

    function setStatus(message) {
        statusText = String(message);
        console.log("Coord readout: " + statusText);
    }

    // QField sets Application.styleHints.colorScheme from its own theme
    // (including a forced Light/Dark choice); the platform call covers the
    // case where the style hint is not exposed. No org.qfield.gui import.
    function detectDarkTheme() {
        var dark = false;
        try {
            var scheme = Application.styleHints.colorScheme;
            if (scheme === Qt.ColorScheme.Dark) {
                dark = true;
            } else if (scheme === Qt.ColorScheme.Light) {
                dark = false;
            } else {
                dark = platformUtilities.isSystemDarkTheme() === true;
            }
        } catch (e) {
            try {
                dark = platformUtilities.isSystemDarkTheme() === true;
            } catch (e2) {
                dark = false;
            }
        }
        darkTheme = dark;
    }

    // ------------------------------------------------------- map markers

    readonly property string pinLayerName: "COORD Pin"

    // Markers are drawn as temporary, session-only memory layers (one point
    // in WGS 84) so they are visible on the map while you pan and zoom, with
    // the dialog closed too. Nothing is saved to the project file.

    function removeMarkerLayer(layerName) {
        try {
            var old = qgisProject.mapLayersByName(layerName);
            for (var i = 0; i < old.length; i++) {
                ProjectUtils.removeMapLayer(qgisProject, old[i]);
            }
        } catch (e) {
            // layer registry may not expose the name lookup on old builds
        }
    }

    function addPointMarker(layerName, lat, lon) {
        removeMarkerLayer(layerName);
        try {
            var json = JSON.stringify({
                type: "FeatureCollection",
                features: [{
                    type: "Feature",
                    properties: { label: layerName },
                    geometry: { type: "Point", coordinates: [lon, lat] }
                }]
            });
            var wgs = CoordinateReferenceSystemUtils.wgs84Crs();
            var layer = LayerUtils.memoryLayerFromJsonString(layerName, json, wgs);
            if (!layer) return;
            ProjectUtils.addMapLayer(qgisProject, layer);
        } catch (e) {
            // marker is a convenience: the numeric readout still works
        }
    }

    function removePinMarker() {
        removeMarkerLayer(pinLayerName);
    }

    function showPinMarker(lat, lon) {
        addPointMarker(pinLayerName, lat, lon);
    }

    function removeTargetMarker() {
        removeMarkerLayer(targetLayerName);
    }

    function showTargetMarker(lat, lon) {
        addPointMarker(targetLayerName, lat, lon);
    }

    // QgsPoint is a value type: x/y are properties in QML, but accept the
    // method form too so a Qt/QGIS version change cannot break the readout.
    function ptX(p) {
        if (!p) return NaN;
        try {
            return typeof p.x === "function" ? Number(p.x()) : Number(p.x);
        } catch (e) {
            return NaN;
        }
    }

    function ptY(p) {
        if (!p) return NaN;
        try {
            return typeof p.y === "function" ? Number(p.y()) : Number(p.y);
        } catch (e) {
            return NaN;
        }
    }

    // longitude/latitude in WGS 84 -> EPSG code -> { x, y } or null
    function reprojectFromWgs84(lat, lon, epsg) {
        try {
            var src = CoordinateReferenceSystemUtils.wgs84Crs();
            var dst = CoordinateReferenceSystemUtils.fromDescription(epsg);
            var pt = GeometryUtils.point(lon, lat);
            var out = GeometryUtils.reprojectPoint(pt, src, dst);
            var x = ptX(out);
            var y = ptY(out);
            if (isNaN(x) || isNaN(y)) return null;
            return { x: x, y: y };
        } catch (e) {
            return null;
        }
    }

    // Grid CRS used for grid deltas/azimuths: PRS 92 PTM where covered,
    // WGS 84 UTM otherwise.
    function gridFor(lat, lon) {
        var zone = Coords.ptmZone(lon);
        if (zone > 0) return { epsg: "EPSG:" + (3120 + zone), label: "PRS 92 PTM Z" + zone };
        return { epsg: "EPSG:" + Coords.utmEpsg(lon, lat), label: "WGS 84 " + Coords.utmLabel(lon, lat) };
    }

    // Grid delta/azimuth from point 1 to point 2, using the grid of the
    // FROM point. Returns { dist, az, dE, dN, grid } or null.
    function deltaInfo(lat1, lon1, lat2, lon2) {
        var g = gridFor(lat1, lon1);
        var a = reprojectFromWgs84(lat1, lon1, g.epsg);
        var b = reprojectFromWgs84(lat2, lon2, g.epsg);
        if (!a || !b) return null;
        var dE = b.x - a.x;
        var dN = b.y - a.y;
        var dist = Math.sqrt(dE * dE + dN * dN);
        var az = (Math.atan2(dE, dN) * 180 / Math.PI + 360) % 360;
        if (!isFinite(dist) || !isFinite(az)) return null;
        return { dist: dist, az: az, dE: dE, dN: dN, grid: g.label };
    }

    function signedCoord(v) {
        return (v >= 0 ? "+" : "-") + Coords.formatCoord(Math.abs(v));
    }

    // All display lines for one WGS 84 point.
    function buildRows(lat, lon) {
        var rows = [];

        rows.push({ label: "WGS 84 · DMS", value: Coords.formatDms(lat, lon) });
        rows.push({ label: "WGS 84 · DD", value: Coords.formatDD2(lat, lon) });

        var prs = reprojectFromWgs84(lat, lon, "EPSG:4684");
        if (prs) {
            rows.push({ label: "PRS 92 · DMS", value: Coords.formatDms(prs.y, prs.x) });
            rows.push({ label: "PRS 92 · DD", value: Coords.formatDD2(prs.y, prs.x) });
        } else {
            rows.push({ label: "PRS 92 · DMS", value: "not available" });
            rows.push({ label: "PRS 92 · DD", value: "not available" });
        }

        var utmEpsg = Coords.utmEpsg(lon, lat);
        var utm = reprojectFromWgs84(lat, lon, "EPSG:" + utmEpsg);
        rows.push({
            label: "Grid · WGS 84 " + Coords.utmLabel(lon, lat),
            value: utm ? Coords.formatGrid(utm.x, utm.y) : "not available"
        });
        var utmCs = Coords.utmConvergenceScale(lat, lon);
        if (utmCs) {
            rows.push({
                label: "γ / k · " + Coords.utmLabel(lon, lat),
                value: "γ " + Coords.formatConvergenceSigned(utmCs.gamma) + "  ·  k " + Coords.formatScaleFactor(utmCs.k)
            });
        }

        var zone = Coords.ptmZone(lon);
        if (zone > 0) {
            var ptm = reprojectFromWgs84(lat, lon, "EPSG:" + (3120 + zone));
            rows.push({
                label: "Grid · PRS 92 PTM Z" + zone,
                value: ptm ? Coords.formatGrid(ptm.x, ptm.y) : "not available"
            });
        } else {
            rows.push({ label: "Grid · PRS 92 PTM", value: "outside zones (116–126°E)" });
        }
        var ptmCs = Coords.ptmConvergenceScale(lat, lon);
        if (zone > 0 && ptmCs) {
            rows.push({
                label: "γ / k · PTM Z" + ptmCs.zone,
                value: "γ " + Coords.formatConvergenceSigned(ptmCs.gamma) + "  ·  k " + Coords.formatScaleFactor(ptmCs.k)
            });
        }

        return rows;
    }

    // --------------------------------------------------------- clipboard stamps

    function two(n) {
        return n < 10 ? "0" + n : String(n);
    }

    function nowStamp() {
        var d = new Date();
        return d.getFullYear() + "-" + two(d.getMonth() + 1) + "-" + two(d.getDate())
            + " " + two(d.getHours()) + ":" + two(d.getMinutes()) + ":" + two(d.getSeconds());
    }

    function myFixStamp() {
        var s = nowStamp();
        if (hasFix) {
            if (myAcc >= 0) s += " · ±" + myAcc.toFixed(3) + " m";
            if (gnssQuality !== "") s += " · " + gnssQuality;
        }
        return s;
    }

    // ------------------------------------------------------------- live GNSS

    function refreshGnss() {
        detectDarkTheme();
        var pos = null;
        try {
            pos = iface.positioning();
        } catch (e) {
            pos = null;
        }
        if (!pos) {
            hasFix = false;
            myState = "unavailable";
            myRows = [];
            gnssInfo = "";
            gnssQuality = "";
            myWarn = false;
            updateDelta();
            updateTargetDelta();
            return;
        }

        var active = false;
        try {
            active = pos.active === true;
        } catch (e1) {
            active = false;
        }
        if (!active) {
            hasFix = false;
            myState = "GNSS off";
            myRows = [];
            gnssInfo = "";
            gnssQuality = "";
            myWarn = false;
            updateDelta();
            updateTargetDelta();
            return;
        }

        var pi = null;
        try {
            pi = pos.positionInformation;
        } catch (e2) {
            pi = null;
        }
        if (!pi || !pi.latitudeValid || !pi.longitudeValid) {
            hasFix = false;
            myState = "waiting for fix…";
            myRows = [];
            gnssInfo = "";
            gnssQuality = "";
            myWarn = false;
            updateDelta();
            updateTargetDelta();
            return;
        }

        myLat = Number(pi.latitude);
        myLon = Number(pi.longitude);
        myAcc = pi.haccValid ? Number(pi.hacc) : -1;
        hasFix = true;
        myState = myAcc >= 0 ? "live · ±" + myAcc.toFixed(2) + " m" : "live";

        // GNSS quality strip: quality, satellites, HDOP, elevation ± accuracy,
        // and a "stale" flag when the fix timestamp is old.
        var parts = [];
        var quality = "";
        var age = NaN;
        try {
            quality = String(pi.qualityDescription || "").trim();
            if (quality === "") quality = String(pi.fixStatusDescription || "").trim();
        } catch (eq) {
            quality = "";
        }
        try {
            var sats = pi.satellitesUsed;
            if (typeof sats === "number" && isFinite(sats) && sats > 0) parts.push(sats + " sats");
        } catch (es) {}
        try {
            var hdop = pi.hdop;
            if (typeof hdop === "number" && isFinite(hdop) && hdop > 0) parts.push("HDOP " + hdop.toFixed(2));
        } catch (eh) {}
        try {
            if (pi.elevationValid && typeof pi.elevation === "number" && isFinite(pi.elevation)) {
                var elev = "elev " + Number(pi.elevation).toFixed(2) + " m";
                if (pi.vaccValid && typeof pi.vacc === "number" && isFinite(pi.vacc)) {
                    elev += " ± " + Math.abs(Number(pi.vacc)).toFixed(2) + " m";
                }
                parts.push(elev);
            }
        } catch (ev) {}
        try {
            if (pi.utcDateTime) age = (Date.now() - pi.utcDateTime.getTime()) / 1000;
        } catch (ea) {
            age = NaN;
        }
        if (isFinite(age) && age > staleWarnSeconds) parts.push("stale");
        gnssInfo = parts.join(" · ");
        gnssQuality = quality;
        myWarn = (myAcc >= 0 && myAcc > accuracyWarnMetres) || (age > staleWarnSeconds);

        myRows = buildRows(myLat, myLon);
        updateDelta();
        updateTargetDelta();
    }

    // ------------------------------------------------------------------- pin

    function mapCentre() {
        var ms = mapCanvas ? mapCanvas.mapSettings : null;
        if (!ms) return null;
        try {
            var c = ms.getCenter(true);
            if (c && !isNaN(ptX(c)) && !isNaN(ptY(c))) return c;
        } catch (e) {
            // fall through to the property
        }
        try {
            var p = ms.center;
            if (p && !isNaN(ptX(p)) && !isNaN(ptY(p))) return p;
        } catch (e2) {
            // nothing usable
        }
        return null;
    }

    // -------------------------------------------------------- pin picking
    // Two-step placement: the target sits at the map centre (the centre of
    // the map canvas, QField's crosshair spot), the map stays fully movable
    // while you pan it, and OK captures whatever is at the centre.

    // Screen position of the map centre, in overlay coordinates (the overlay
    // fills the window; the map canvas may not, because of toolbars/margins).
    function updatePinIndicatorPosition() {
        try {
            var ms = mapCanvas.mapSettings;
            var c = ms.getCenter(true);
            var scr = ms.coordinateToScreen(c);
            var p = mapCanvas.mapToItem(overlay, Number(scr.x), Number(scr.y));
            pinMarkerX = Number(p.x);
            pinMarkerY = Number(p.y);
        } catch (e) {
            pinMarkerX = overlay.width / 2;
            pinMarkerY = overlay.height / 2;
        }
    }

    // WGS 84 lat/lon of the current map centre, or null.
    function mapCentreWgs84() {
        var ms = mapCanvas ? mapCanvas.mapSettings : null;
        if (!ms) return null;
        var centre = mapCentre();
        if (!centre) return null;
        try {
            var wgs = GeometryUtils.reprojectPoint(centre, ms.destinationCrs,
                                                   CoordinateReferenceSystemUtils.wgs84Crs());
            var lat = ptY(wgs);
            var lon = ptX(wgs);
            if (isNaN(lat) || isNaN(lon)) return null;
            return { lat: lat, lon: lon };
        } catch (e) {
            return null;
        }
    }

    function refreshPending() {
        if (!picking) {
            pendingCoords = "";
            pendingDeltaText = "";
            return;
        }
        updatePinIndicatorPosition();
        var c = mapCentreWgs84();
        pendingCoords = c ? Coords.formatDD2(c.lat, c.lon) : "map centre not convertible to WGS 84";
        if (c && hasFix) {
            var d = deltaInfo(myLat, myLon, c.lat, c.lon);
            pendingDeltaText = d
                ? "To target: " + Coords.formatDistance3(d.dist)
                  + " · Az " + Coords.formatAzimuthDms(d.az)
                  + " · " + Coords.formatQuadrantBearing(d.az)
                : "";
        } else {
            pendingDeltaText = "";
        }
    }

    function startPicking() {
        picking = true;
        refreshPending();
        setStatus("Move the map under the pin, then press OK.");
    }

    function cancelPicking() {
        picking = false;
        pendingCoords = "";
        pendingDeltaText = "";
        setStatus("Pin not changed.");
    }

    function confirmPin() {
        picking = false;
        pendingCoords = "";
        pendingDeltaText = "";
        dropPin();
    }

    function dropPin() {
        var ms = mapCanvas ? mapCanvas.mapSettings : null;
        if (!ms) {
            setStatus("Map is not available.");
            return;
        }
        var centre = mapCentre();
        if (!centre) {
            setStatus("Could not read the map centre.");
            return;
        }

        var wgs = null;
        try {
            var dst = CoordinateReferenceSystemUtils.wgs84Crs();
            wgs = GeometryUtils.reprojectPoint(centre, ms.destinationCrs, dst);
        } catch (e) {
            wgs = null;
        }
        if (!wgs) {
            setStatus("Could not convert the map centre to WGS 84. Project CRS may be local/unknown.");
            return;
        }

        var lat = ptY(wgs);
        var lon = ptX(wgs);
        if (isNaN(lat) || isNaN(lon)) {
            setStatus("Map centre is not a valid coordinate.");
            return;
        }

        pinLat = lat;
        pinLon = lon;
        hasPin = true;
        pinRows = buildRows(pinLat, pinLon);
        pinState = "pinned at map centre";
        pinStamp = nowStamp() + (gnssQuality !== "" ? " · " + gnssQuality : "");
        showPinMarker(pinLat, pinLon);
        updateDelta();
        setStatus("Pin dropped.");
    }

    function clearPin() {
        hasPin = false;
        pinRows = [];
        pinState = "No pin dropped";
        pinStamp = "";
        deltaText = "";
        removePinMarker();
        setStatus("Pin cleared.");
    }

    function updateDelta() {
        if (!hasPin || !hasFix) {
            deltaText = "";
            return;
        }
        var d = deltaInfo(pinLat, pinLon, myLat, myLon);
        if (!d) {
            deltaText = "";
            return;
        }
        deltaText = "Pin → you: " + Coords.formatDistance3(d.dist)
            + " · Az " + Coords.formatAzimuthDms(d.az)
            + "\nBearing " + Coords.formatQuadrantBearing(d.az)
            + " · ΔE " + signedCoord(d.dE) + "  ΔN " + signedCoord(d.dN)
            + " (" + d.grid + ")";
    }

    // ------------------------------------------------------ target / convert

    function updateTargetDelta() {
        if (!hasTarget) {
            targetDeltaText = "";
            return;
        }
        if (!hasFix) {
            targetDeltaText = "";
            return;
        }
        var d = deltaInfo(myLat, myLon, targetLat, targetLon);
        if (!d) {
            targetDeltaText = "";
            return;
        }
        targetDeltaText = "From you: " + Coords.formatDistance3(d.dist)
            + " · Az " + Coords.formatAzimuthDms(d.az)
            + "\nBearing " + Coords.formatQuadrantBearing(d.az)
            + " · ΔE " + signedCoord(d.dE) + "  ΔN " + signedCoord(d.dN)
            + " (" + d.grid + ")";
    }

    function goToInput() {
        var text = String(inputField.text || "").replace(/^\s+|\s+$/g, "");
        if (text === "") {
            setStatus("Type a coordinate first.");
            return;
        }
        var idx = inputCrsCombo.currentIndex;
        var lat = NaN, lon = NaN;
        if (idx === 0) {
            var ll = Coords.parseLatLon(text);
            if (!ll) {
                setStatus("Could not read that as lat, lon (DD or DMS).");
                return;
            }
            lat = Number(ll.lat);
            lon = Number(ll.lon);
        } else {
            var pair = Coords.parseGridPair(text);
            if (!pair) {
                setStatus("Could not read that as E, N.");
                return;
            }
            var epsg = idx === 6 ? 32651 : (3120 + idx);   // indices 1..5 = PTM Z1..Z5, 6 = UTM 51N
            try {
                var out = GeometryUtils.reprojectPoint(GeometryUtils.point(pair.easting, pair.northing),
                            CoordinateReferenceSystemUtils.fromDescription("EPSG:" + epsg),
                            CoordinateReferenceSystemUtils.wgs84Crs());
                lon = ptX(out);
                lat = ptY(out);
            } catch (e) {
                lat = NaN;
                lon = NaN;
            }
            if (!isFinite(lat) || !isFinite(lon)) {
                setStatus("Could not convert E/N to WGS 84.");
                return;
            }
        }
        if (!isFinite(lat) || !isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
            setStatus("Coordinate out of range.");
            return;
        }
        targetLat = lat;
        targetLon = lon;
        hasTarget = true;
        targetRows = buildRows(lat, lon);
        targetStamp = nowStamp();
        showTargetMarker(lat, lon);
        updateTargetDelta();
        setStatus("Target set.");
    }

    function useTargetAsPin() {
        if (!hasTarget) return;
        pinLat = targetLat;
        pinLon = targetLon;
        hasPin = true;
        pinRows = buildRows(pinLat, pinLon);
        pinState = "pinned at target";
        pinStamp = targetStamp;
        showPinMarker(pinLat, pinLon);
        removeTargetMarker();
        hasTarget = false;
        targetRows = [];
        targetDeltaText = "";
        targetStamp = "";
        updateDelta();
        setStatus("Pin set from target.");
    }

    function clearTarget() {
        hasTarget = false;
        targetRows = [];
        targetDeltaText = "";
        targetStamp = "";
        removeTargetMarker();
        setStatus("Target cleared.");
    }

    // ---------------------------------------------------------------- copy

    function copyRows(title, rows, stamp) {
        if (!rows || rows.length === 0) return;
        var lines = [title];
        for (var i = 0; i < rows.length; i++) lines.push(rows[i].label + ": " + rows[i].value);
        if (typeof stamp === "string" && stamp !== "") {
            lines.push("");
            lines.push(String(stamp));
        }
        try {
            clipper.text = lines.join("\n");
            clipper.selectAll();
            clipper.copy();
            setStatus("Copied " + title + " to clipboard.");
        } catch (e) {
            setStatus("Copy failed: " + e);
        }
    }

    // -------------------------------------------------------------- lifecycle

    function tick() {
        detectDarkTheme();
        refreshGnss();
        refreshPending();
        if (hasTarget) updateTargetDelta();
    }

    function show() {
        visible = true;
        picking = false;
        pendingCoords = "";
        pendingDeltaText = "";
        detectDarkTheme();
        if (!crsTouched) {
            var c0 = mapCentreWgs84();
            var z0 = c0 ? Coords.ptmZone(c0.lon) : 0;
            inputCrsCombo.currentIndex = z0 > 0 ? z0 : 6;
        }
        if (hasTarget) updateTargetDelta();
        statusText = "Press \"Drop pin…\", move the map, then OK to capture.";
        refreshGnss();
        gnssTimer.restart();
    }

    function hide() {
        visible = false;
        picking = false;
        pendingCoords = "";
        pendingDeltaText = "";
        gnssTimer.stop();
    }

    Timer {
        id: gnssTimer
        interval: 500
        repeat: true
        running: false
        onTriggered: overlay.tick()
    }

    // Off-screen TextEdit used only to drive the system clipboard.
    TextEdit {
        id: clipper
        width: 1
        height: 1
        opacity: 0
    }

    // -------------------------------------------------------------------- UI

    // Centre target: shown only while picking. Sits at the map centre (the
    // crosshair spot) and stays put on screen while the map moves underneath.
    Item {
        id: centrePin
        visible: overlay.picking
        z: 3
        width: 48
        height: 48
        x: overlay.pinMarkerX - width / 2
        y: overlay.pinMarkerY - height / 2

        // outer white ring
        Rectangle {
            anchors.centerIn: parent
            width: 32
            height: 32
            radius: 16
            color: "transparent"
            border.width: 3
            border.color: "#FFFFFF"
        }

        // inner blue ring
        Rectangle {
            anchors.centerIn: parent
            width: 22
            height: 22
            radius: 11
            color: "transparent"
            border.width: 2
            border.color: "#1565C0"
        }

        // ticks N / S / E / W
        Rectangle { x: 23; y: 0; width: 2; height: 8; color: "#FFFFFF" }
        Rectangle { x: 23; y: 40; width: 2; height: 8; color: "#FFFFFF" }
        Rectangle { x: 0; y: 23; width: 8; height: 2; color: "#FFFFFF" }
        Rectangle { x: 40; y: 23; width: 8; height: 2; color: "#FFFFFF" }

        // centre dot
        Rectangle {
            anchors.centerIn: parent
            width: 8
            height: 8
            radius: 4
            color: "#1565C0"
            border.width: 2
            border.color: "#FFFFFF"
        }
    }

    // -- readout panel (normal mode) ------------------------------------------
    // Compact: anchored to the bottom, height follows the content instead of
    // filling the screen, so the map above stays visible and touchable.
    Rectangle {
        id: card
        visible: !overlay.picking

        width: Math.min(Math.max(overlay.width - 24, 280), 400)
        height: inner.implicitHeight + 24
        anchors.horizontalCenter: parent.horizontalCenter
        anchors.bottom: parent.bottom
        anchors.bottomMargin: 16
        radius: 14
        color: overlay.cardColor
        border.width: 1
        border.color: overlay.cardBorderColor

        ColumnLayout {
            id: inner
            x: 12
            y: 12
            width: parent.width - 24
            spacing: 8

            RowLayout {
                Layout.fillWidth: true
                spacing: 8

                Label {
                    text: "Coordinate readout"
                    font.pixelSize: 16
                    font.bold: true
                    color: overlay.textColor
                    Layout.fillWidth: true
                }

                Button {
                    text: "✕"
                    topPadding: 4
                    bottomPadding: 4
                    onClicked: overlay.hide()
                }
            }

            ScrollView {
                id: scroller

                Layout.fillWidth: true
                Layout.preferredHeight: Math.min(contentCol.implicitHeight, overlay.height * 0.55)
                clip: true
                contentWidth: availableWidth
                ScrollBar.horizontal.policy: ScrollBar.AlwaysOff

                ColumnLayout {
                    id: contentCol
                    width: scroller.availableWidth
                    spacing: 8

                    // -- my location -----------------------------------------
                    Rectangle {
                        Layout.fillWidth: true
                        radius: 8
                        color: overlay.panelColor
                        border.width: 1
                        border.color: overlay.panelBorderColor
                        implicitHeight: myCol.implicitHeight + 16

                        ColumnLayout {
                            id: myCol
                            x: 8
                            y: 8
                            width: parent.width - 16
                            spacing: 4

                            RowLayout {
                                Layout.fillWidth: true

                                Label {
                                    text: "My location"
                                    font.bold: true
                                    color: overlay.textColor
                                    Layout.fillWidth: true
                                }

                                Label {
                                    text: overlay.myState
                                    font.pixelSize: 11
                                    color: overlay.secondaryTextColor
                                }
                            }

                            Label {
                                Layout.fillWidth: true
                                visible: overlay.gnssInfo !== ""
                                text: overlay.gnssInfo
                                font.pixelSize: 11
                                wrapMode: Text.WordWrap
                                color: overlay.myWarn ? (overlay.darkTheme ? "#FFB74D" : "#B26A00") : overlay.secondaryTextColor
                            }

                            Repeater {
                                model: overlay.myRows
                                delegate: RowLayout {
                                    Layout.fillWidth: true
                                    spacing: 6

                                    Label {
                                        text: modelData.label
                                        font.pixelSize: 10
                                        color: overlay.mutedTextColor
                                        Layout.preferredWidth: 112
                                        elide: Text.ElideRight
                                    }

                                    Label {
                                        text: modelData.value
                                        font.pixelSize: 12
                                        color: overlay.textColor
                                        Layout.fillWidth: true
                                        wrapMode: Text.WrapAnywhere
                                    }
                                }
                            }

                            Label {
                                Layout.fillWidth: true
                                visible: overlay.myRows.length === 0
                                text: "No GNSS fix yet. Turn positioning on and wait for a fix."
                                font.pixelSize: 11
                                color: overlay.faintTextColor
                                wrapMode: Text.WordWrap
                            }

                            Button {
                                text: "Copy my location"
                                enabled: overlay.myRows.length > 0
                                topPadding: 4
                                bottomPadding: 4
                                onClicked: overlay.copyRows("My location", overlay.myRows, overlay.myFixStamp())
                            }
                        }
                    }

                    // -- pin --------------------------------------------------
                    Rectangle {
                        Layout.fillWidth: true
                        radius: 8
                        color: overlay.panelColor
                        border.width: 1
                        border.color: overlay.panelBorderColor
                        implicitHeight: pinCol.implicitHeight + 16

                        ColumnLayout {
                            id: pinCol
                            x: 8
                            y: 8
                            width: parent.width - 16
                            spacing: 4

                            RowLayout {
                                Layout.fillWidth: true

                                Label {
                                    text: "Pin (map centre)"
                                    font.bold: true
                                    color: overlay.textColor
                                    Layout.fillWidth: true
                                }

                                Label {
                                    text: overlay.pinState
                                    font.pixelSize: 11
                                    color: overlay.secondaryTextColor
                                }
                            }

                            Repeater {
                                model: overlay.pinRows
                                delegate: RowLayout {
                                    Layout.fillWidth: true
                                    spacing: 6

                                    Label {
                                        text: modelData.label
                                        font.pixelSize: 10
                                        color: overlay.mutedTextColor
                                        Layout.preferredWidth: 112
                                        elide: Text.ElideRight
                                    }

                                    Label {
                                        text: modelData.value
                                        font.pixelSize: 12
                                        color: overlay.textColor
                                        Layout.fillWidth: true
                                        wrapMode: Text.WrapAnywhere
                                    }
                                }
                            }

                            Label {
                                Layout.fillWidth: true
                                visible: !overlay.hasPin
                                text: "Press \"Drop pin…\": a target appears at the centre of the map. Move the map under it, then press OK to capture."
                                font.pixelSize: 11
                                color: overlay.faintTextColor
                                wrapMode: Text.WordWrap
                            }

                            Label {
                                Layout.fillWidth: true
                                visible: overlay.deltaText !== ""
                                text: overlay.deltaText
                                font.pixelSize: 11
                                color: overlay.secondaryTextColor
                                wrapMode: Text.WordWrap
                            }

                            RowLayout {
                                Layout.fillWidth: true
                                spacing: 6

                                Button {
                                    text: "Drop pin…"
                                    topPadding: 4
                                    bottomPadding: 4
                                    onClicked: overlay.startPicking()
                                }

                                Button {
                                    text: "Copy pin"
                                    enabled: overlay.pinRows.length > 0
                                    topPadding: 4
                                    bottomPadding: 4
                                    onClicked: overlay.copyRows("Pin (map centre)", overlay.pinRows, overlay.pinStamp)
                                }

                                Button {
                                    text: "Clear"
                                    enabled: overlay.hasPin
                                    topPadding: 4
                                    bottomPadding: 4
                                    onClicked: overlay.clearPin()
                                }
                            }
                        }
                    }

                    // -- target / convert -------------------------------------
                    Rectangle {
                        Layout.fillWidth: true
                        radius: 8
                        color: overlay.panelColor
                        border.width: 1
                        border.color: overlay.panelBorderColor
                        implicitHeight: targetCol.implicitHeight + 16

                        ColumnLayout {
                            id: targetCol
                            x: 8
                            y: 8
                            width: parent.width - 16
                            spacing: 4

                            RowLayout {
                                Layout.fillWidth: true

                                Label {
                                    text: "Target / convert"
                                    font.bold: true
                                    color: overlay.textColor
                                    Layout.fillWidth: true
                                }

                                Label {
                                    visible: overlay.hasTarget
                                    text: "COORD Target"
                                    font.pixelSize: 11
                                    color: overlay.secondaryTextColor
                                }
                            }

                            TextField {
                                id: inputField
                                Layout.fillWidth: true
                                font.pixelSize: 12
                                placeholderText: "E N (grid)  or  lat, lon / DMS"
                                onAccepted: overlay.goToInput()
                            }

                            RowLayout {
                                Layout.fillWidth: true
                                spacing: 6

                                ComboBox {
                                    id: inputCrsCombo
                                    Layout.fillWidth: true
                                    font.pixelSize: 12
                                    model: ["Geographic WGS 84 (DMS / DD)", "PRS 92 PTM Zone 1", "PRS 92 PTM Zone 2", "PRS 92 PTM Zone 3", "PRS 92 PTM Zone 4", "PRS 92 PTM Zone 5", "WGS 84 UTM 51N"]
                                    onActivated: overlay.crsTouched = true
                                }

                                Button {
                                    text: "Go"
                                    topPadding: 4
                                    bottomPadding: 4
                                    onClicked: overlay.goToInput()
                                }
                            }

                            Repeater {
                                model: overlay.targetRows
                                delegate: RowLayout {
                                    Layout.fillWidth: true
                                    spacing: 6

                                    Label {
                                        text: modelData.label
                                        font.pixelSize: 10
                                        color: overlay.mutedTextColor
                                        Layout.preferredWidth: 112
                                        elide: Text.ElideRight
                                    }

                                    Label {
                                        text: modelData.value
                                        font.pixelSize: 12
                                        color: overlay.textColor
                                        Layout.fillWidth: true
                                        wrapMode: Text.WrapAnywhere
                                    }
                                }
                            }

                            Label {
                                Layout.fillWidth: true
                                visible: !overlay.hasTarget
                                text: "Type a target coordinate and press Go — converts it to all formats, drops a COORD Target marker and shows distance/azimuth from you."
                                font.pixelSize: 11
                                color: overlay.faintTextColor
                                wrapMode: Text.WordWrap
                            }

                            Label {
                                Layout.fillWidth: true
                                visible: overlay.targetDeltaText !== ""
                                text: overlay.targetDeltaText
                                font.pixelSize: 11
                                color: overlay.secondaryTextColor
                                wrapMode: Text.WordWrap
                            }

                            RowLayout {
                                Layout.fillWidth: true
                                spacing: 6

                                Button {
                                    text: "Copy target"
                                    enabled: overlay.targetRows.length > 0
                                    topPadding: 4
                                    bottomPadding: 4
                                    onClicked: overlay.copyRows("Target", overlay.targetRows, overlay.targetStamp)
                                }

                                Button {
                                    text: "Use as pin"
                                    enabled: overlay.hasTarget
                                    topPadding: 4
                                    bottomPadding: 4
                                    onClicked: overlay.useTargetAsPin()
                                }

                                Button {
                                    text: "Clear"
                                    enabled: overlay.hasTarget
                                    topPadding: 4
                                    bottomPadding: 4
                                    onClicked: overlay.clearTarget()
                                }
                            }
                        }
                    }
                }
            }

            // -- status --------------------------------------------------------
            Label {
                Layout.fillWidth: true
                text: overlay.statusText
                font.pixelSize: 11
                color: overlay.secondaryTextColor
                wrapMode: Text.WordWrap
                maximumLineCount: 2
                elide: Text.ElideRight
            }

            RowLayout {
                Layout.fillWidth: true

                Item { Layout.fillWidth: true }

                Button {
                    text: "Close"
                    topPadding: 4
                    bottomPadding: 4
                    onClicked: overlay.hide()
                }
            }
        }
    }

    // -- pick bar (picking mode) ----------------------------------------------
    // Slim bar at the bottom while the map is panned under the centre target.
    // The rest of the screen is the live map: no dim, no tap catcher.
    Rectangle {
        id: pickBar
        visible: overlay.picking

        width: Math.min(Math.max(overlay.width - 24, 280), 400)
        height: pickCol.implicitHeight + 20
        anchors.horizontalCenter: parent.horizontalCenter
        anchors.bottom: parent.bottom
        anchors.bottomMargin: 16
        radius: 14
        color: overlay.cardColor
        border.width: 1
        border.color: overlay.cardBorderColor

        ColumnLayout {
            id: pickCol
            x: 10
            y: 10
            width: parent.width - 20
            spacing: 6

            Label {
                Layout.fillWidth: true
                text: "Move the map under the pin, then press OK to capture."
                font.pixelSize: 13
                font.bold: true
                color: overlay.textColor
                wrapMode: Text.WordWrap
            }

            Label {
                Layout.fillWidth: true
                text: overlay.pendingCoords
                font.pixelSize: 12
                color: overlay.secondaryTextColor
                wrapMode: Text.WrapAnywhere
            }

            Label {
                Layout.fillWidth: true
                visible: overlay.pendingDeltaText !== ""
                text: overlay.pendingDeltaText
                font.pixelSize: 11
                color: overlay.secondaryTextColor
                wrapMode: Text.WordWrap
            }

            RowLayout {
                Layout.fillWidth: true
                spacing: 8

                Button {
                    text: "Cancel"
                    Layout.fillWidth: true
                    onClicked: overlay.cancelPicking()
                }

                Button {
                    text: "OK"
                    Layout.fillWidth: true
                    highlighted: true
                    onClicked: overlay.confirmPin()
                }
            }
        }
    }
}
