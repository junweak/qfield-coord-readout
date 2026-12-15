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
// EPSG:4684 and PTM grid, zone picked from longitude). Read-only: nothing is
// written to the project, no layers are created.
// ---------------------------------------------------------------------------

Rectangle {
    id: overlay

    anchors.fill: parent
    color: "#99000000"
    visible: false
    z: 20000

    property var mainWindow: null
    property var mapCanvas: null

    property string statusText: ""

    // live GNSS
    property bool hasFix: false
    property double myLat: 0
    property double myLon: 0
    property double myAcc: -1
    property string myState: "GNSS off"
    property var myRows: []

    // pin at map centre
    property bool hasPin: false
    property double pinLat: 0
    property double pinLon: 0
    property var pinRows: []
    property string pinState: "No pin dropped"
    property string deltaText: ""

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

        return rows;
    }

    // ------------------------------------------------------------- live GNSS

    function refreshGnss() {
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
            updateDelta();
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
            updateDelta();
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
            updateDelta();
            return;
        }

        myLat = Number(pi.latitude);
        myLon = Number(pi.longitude);
        myAcc = pi.haccValid ? Number(pi.hacc) : -1;
        hasFix = true;
        myState = myAcc >= 0 ? "live · ±" + myAcc.toFixed(2) + " m" : "live";
        myRows = buildRows(myLat, myLon);
        updateDelta();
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
        updateDelta();
        setStatus("Pin dropped.");
    }

    function clearPin() {
        hasPin = false;
        pinRows = [];
        pinState = "No pin dropped";
        deltaText = "";
        setStatus("Pin cleared.");
    }

    function updateDelta() {
        if (!hasPin || !hasFix) {
            deltaText = "";
            return;
        }
        var d = Coords.distanceMeters(pinLat, pinLon, myLat, myLon);
        var b = Coords.bearingDeg(pinLat, pinLon, myLat, myLon);
        deltaText = "Pin → my location: " + Coords.formatDistance(d) + " · bearing " + Coords.formatBearing(b);
    }

    // ---------------------------------------------------------------- copy

    function copyRows(title, rows) {
        if (!rows || rows.length === 0) return;
        var lines = [title];
        for (var i = 0; i < rows.length; i++) lines.push(rows[i].label + ": " + rows[i].value);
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

    function show() {
        visible = true;
        statusText = "Pan the map to the spot, then press \"Drop pin here\".";
        refreshGnss();
        gnssTimer.restart();
    }

    function hide() {
        visible = false;
        gnssTimer.stop();
    }

    Timer {
        id: gnssTimer
        interval: 500
        repeat: true
        running: false
        onTriggered: overlay.refreshGnss()
    }

    // Off-screen TextEdit used only to drive the system clipboard.
    TextEdit {
        id: clipper
        width: 1
        height: 1
        opacity: 0
    }

    // -------------------------------------------------------------------- UI

    Rectangle {
        id: card

        width: Math.min(Math.max(overlay.width - 20, 280), 520)
        height: Math.min(Math.max(overlay.height - 32, 300), 720)
        anchors.centerIn: parent
        radius: 14
        color: "#FAFAFA"
        border.width: 1
        border.color: "#C8C8C8"

        ColumnLayout {
            anchors.fill: parent
            anchors.margins: 12
            spacing: 8

            RowLayout {
                Layout.fillWidth: true
                spacing: 8

                Label {
                    text: "Coordinate readout"
                    font.pixelSize: 18
                    font.bold: true
                    Layout.fillWidth: true
                }

                Button {
                    text: "✕"
                    onClicked: overlay.hide()
                }
            }

            ScrollView {
                id: scroller

                Layout.fillWidth: true
                Layout.fillHeight: true
                clip: true
                contentWidth: availableWidth
                ScrollBar.horizontal.policy: ScrollBar.AlwaysOff

                ColumnLayout {
                    width: scroller.availableWidth
                    spacing: 10

                    // -- my location -----------------------------------------
                    Rectangle {
                        Layout.fillWidth: true
                        radius: 8
                        color: "#FFFFFF"
                        border.width: 1
                        border.color: "#DDDDDD"
                        implicitHeight: myCol.implicitHeight + 20

                        ColumnLayout {
                            id: myCol
                            x: 10
                            y: 10
                            width: parent.width - 20
                            spacing: 6

                            RowLayout {
                                Layout.fillWidth: true

                                Label {
                                    text: "My location"
                                    font.bold: true
                                    Layout.fillWidth: true
                                }

                                Label {
                                    text: overlay.myState
                                    font.pixelSize: 11
                                    color: "#666666"
                                }
                            }

                            Repeater {
                                model: overlay.myRows
                                delegate: RowLayout {
                                    Layout.fillWidth: true
                                    spacing: 6

                                    Label {
                                        text: modelData.label
                                        font.pixelSize: 11
                                        color: "#777777"
                                        Layout.preferredWidth: 132
                                        elide: Text.ElideRight
                                    }

                                    Label {
                                        text: modelData.value
                                        font.pixelSize: 12
                                        color: "#222222"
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
                                color: "#888888"
                                wrapMode: Text.WordWrap
                            }

                            Button {
                                text: "Copy my location"
                                enabled: overlay.myRows.length > 0
                                onClicked: overlay.copyRows("My location", overlay.myRows)
                            }
                        }
                    }

                    // -- pin --------------------------------------------------
                    Rectangle {
                        Layout.fillWidth: true
                        radius: 8
                        color: "#FFFFFF"
                        border.width: 1
                        border.color: "#DDDDDD"
                        implicitHeight: pinCol.implicitHeight + 20

                        ColumnLayout {
                            id: pinCol
                            x: 10
                            y: 10
                            width: parent.width - 20
                            spacing: 6

                            RowLayout {
                                Layout.fillWidth: true

                                Label {
                                    text: "Pin (map centre)"
                                    font.bold: true
                                    Layout.fillWidth: true
                                }

                                Label {
                                    text: overlay.pinState
                                    font.pixelSize: 11
                                    color: "#666666"
                                }
                            }

                            Repeater {
                                model: overlay.pinRows
                                delegate: RowLayout {
                                    Layout.fillWidth: true
                                    spacing: 6

                                    Label {
                                        text: modelData.label
                                        font.pixelSize: 11
                                        color: "#777777"
                                        Layout.preferredWidth: 132
                                        elide: Text.ElideRight
                                    }

                                    Label {
                                        text: modelData.value
                                        font.pixelSize: 12
                                        color: "#222222"
                                        Layout.fillWidth: true
                                        wrapMode: Text.WrapAnywhere
                                    }
                                }
                            }

                            Label {
                                Layout.fillWidth: true
                                visible: !overlay.hasPin
                                text: "Put the crosshair on the spot you need, leave the map still, then press \"Drop pin here\"."
                                font.pixelSize: 11
                                color: "#888888"
                                wrapMode: Text.WordWrap
                            }

                            Label {
                                Layout.fillWidth: true
                                visible: overlay.deltaText !== ""
                                text: overlay.deltaText
                                font.pixelSize: 11
                                color: "#555555"
                                wrapMode: Text.WordWrap
                            }

                            RowLayout {
                                Layout.fillWidth: true
                                spacing: 8

                                Button {
                                    text: "Drop pin here"
                                    onClicked: overlay.dropPin()
                                }

                                Button {
                                    text: "Copy pin"
                                    enabled: overlay.pinRows.length > 0
                                    onClicked: overlay.copyRows("Pin (map centre)", overlay.pinRows)
                                }

                                Button {
                                    text: "Clear"
                                    enabled: overlay.hasPin
                                    onClicked: overlay.clearPin()
                                }
                            }
                        }
                    }
                }
            }

            // -- status + close ------------------------------------------------
            Label {
                Layout.fillWidth: true
                text: overlay.statusText
                font.pixelSize: 12
                color: "#333333"
                wrapMode: Text.WordWrap
                maximumLineCount: 3
                elide: Text.ElideRight
            }

            RowLayout {
                Layout.fillWidth: true

                Item { Layout.fillWidth: true }

                Button {
                    text: "Close"
                    onClicked: overlay.hide()
                }
            }
        }
    }
}
