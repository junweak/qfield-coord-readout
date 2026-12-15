import QtQuick
import QtQuick.Controls
import org.qfield.core 1.0

// ---------------------------------------------------------------------------
// Coord Readout - QField plugin entry point
//
// Adds a "COORD" button to the plugins toolbar. Tapping it opens the readout
// panel (qml/CoordReadoutDialog.qml): DMS, DD and grid coordinates of the
// live GNSS position and of a pin dropped at the map centre, in WGS 84 and
// PRS 92. Pure readout — no layers, no files.
// ---------------------------------------------------------------------------

Item {
    id: root

    property var overlayItem: null
    property int registerAttempts: 0

    Rectangle {
        id: button

        objectName: "coordReadoutButton"
        width: 44
        height: 44
        radius: 22
        color: tap.pressed ? "#CC0D47A1" : "#E61565C0"
        border.width: 1
        border.color: "#FFFFFF"

        Text {
            anchors.centerIn: parent
            text: "COORD"
            color: "#FFFFFF"
            font.pixelSize: 11
            font.bold: true
        }

        MouseArea {
            id: tap
            anchors.fill: parent
            onClicked: root.openOverlay()
        }
    }

    // The plugin toolbar may not exist yet when the plugin is loaded.
    Timer {
        id: registerTimer
        interval: 400
        repeat: true
        running: false
        onTriggered: {
            if (root.register()) {
                running = false;
            } else {
                root.registerAttempts += 1;
                if (root.registerAttempts > 25) {
                    running = false;
                    console.log("Coord readout: could not reach the plugin toolbar");
                }
            }
        }
    }

    function register() {
        try {
            iface.addItemToPluginsToolbar(button);
            return true;
        } catch (e) {
            return false;
        }
    }

    function toast(message) {
        try {
            iface.mainWindow().displayToast(String(message));
        } catch (e) {
            console.log("Coord readout: " + message);
        }
    }

    function openOverlay() {
        var mw = null;
        try {
            mw = iface.mainWindow();
        } catch (e) {
            mw = null;
        }
        if (!mw || !mw.contentItem) {
            toast("QField is still starting up");
            return;
        }

        if (!overlayItem) {
            var component = Qt.createComponent("qml/CoordReadoutDialog.qml");
            if (component.status !== Component.Ready) {
                toast("Coord readout: " + component.errorString());
                return;
            }
            overlayItem = component.createObject(mw.contentItem, {
                "mainWindow": mw,
                "mapCanvas": iface.mapCanvas()
            });
        }
        if (overlayItem) {
            overlayItem.show();
        }
    }

    Component.onCompleted: {
        if (!register()) {
            registerTimer.running = true;
        }
    }
}
