# Coord Readout — QField plugin

Shows the coordinates of **your live GNSS position** and of a **pin dropped at
the map centre**, on one small panel. Read-only: it creates no layers and
writes nothing to the project or to your survey data.

## What it shows

For each point, in both WGS 84 and PRS 92:

| Line | Example |
|---|---|
| WGS 84 · DMS | `9°07'42.123"N  125°32'21.456"E` |
| WGS 84 · DD | `9.1283675, 125.5392933` |
| PRS 92 · DMS | same format, PRS 92 datum (EPSG:4684) |
| PRS 92 · DD | same format, PRS 92 datum |
| Grid · WGS 84 UTM 51N | `E 513,204.567   N 1,007,845.003` |
| Grid · PRS 92 PTM Z5 | `E …   N …`, 3 decimals, thousands separated |

Formatting follows the house convention: **DD 7 decimals, DMS seconds 3
decimals, grid 3 decimals** with thousands separators.

- The **grid zone is picked from longitude**: WGS 84 UTM zone from
  `floor((lon + 180) / 6) + 1`, PRS 92 PTM zone from the 116–126°E bands
  (EPSG:3121–3125). Outside PTM coverage the grid line says so.
- **My location** updates twice a second while the panel is open and shows the
  horizontal accuracy when the receiver reports it (`live · ±0.35 m`).
- **Pin** is placed in two steps: press **Drop pin…** and a target (ring and
  crosshair) appears at the **map centre**; the readout panel collapses to a
  slim bar at the bottom so the map stays fully movable — pan it until the
  target is on the spot, then press **OK** to capture that centre point
  (`mapCanvas.mapSettings.getCenter(true)`). **Cancel** leaves the old pin
  untouched. While picking, the bar shows a live WGS 84 DD readout of the
  map centre. When both a pin and a fix exist the panel shows the
  straight-line **distance and bearing from the pin to you**.
  The captured pin is also **shown on the map** as a marker: finalising adds
  a session-only memory layer named `COORD Pin` (one point, WGS 84), which
  stays visible while you pan, zoom and with the panel closed. **Clear**
  removes the layer. It is never saved to the project.
- **Theme-aware, slightly transparent panel** — the card and inner panels use
  ~90 % opaque colours that follow QField's dark/light appearance (via
  `Application.styleHints.colorScheme`, falling back to
  `platformUtilities.isSystemDarkTheme()`), so text stays readable in either
  theme while the map shows faintly through.
- **Copy** puts the block (one line per datum / grid) on the clipboard.

## Requirements

| | |
|---|---|
| QField | **4.x** — uses `org.qfield.core` (`GeometryUtils`, `CoordinateReferenceSystemUtils`), `iface.positioning()`, `mapSettings.getCenter(true)` |
| Permissions | none (no file access, no network) |
| Install | app-wide plugin, zip |

## Install

**From URL (recommended)**

1. QField → side dashboard → gear → **Plugins**
2. **Install plugin from URL** → paste
   `https://github.com/junweak/qfield-coord-readout/releases/latest/download/coord-readout-v1.2.0.zip`
3. **Enable** the plugin in the list (installing disables it) and accept the
   prompt.

**From file:** copy `dist/coord-readout-v1.2.0.zip` to the phone and pick it in
the same Plugins screen.

## Use

1. Tap **COORD** in the plugin toolbar (next to DXF).
2. **My location** fills in as soon as the GNSS has a fix. If it says
   `GNSS off`, turn positioning on in QField first.
3. To read a point you do not stand on: press **Drop pin…**. The panel
   collapses to a bottom bar and a target appears at the map centre. Pan the
   map (it stays movable) until the target is on the spot, then press **OK**.
   A `COORD Pin` marker appears on the map at that spot and the pin keeps its
   coordinates while you pan away; **Clear** removes both the pin and its
   marker layer. **Cancel** exits picking without changing the pin.
4. **Copy my location** / **Copy pin** copy the formatted block.

## Notes and limits

- The pin is captured at the **map centre** (you move the map under the centre
  target), not by tapping the map. That keeps QField's map gestures untouched
  (no tap catcher over the map) and is stable across QField releases.
- The readout panel is bottom-anchored, its height follows the content (capped
  at 55% of the screen with internal scroll), and picking mode hides it for a
  slim bar, so the panel no longer covers most of the display.
- Coordinates come from QGIS' PROJ through
  `GeometryUtils.reprojectPoint`, so PRS 92 conversion uses whatever datum
  transformation QGIS has configured — the same numbers QGIS and QField's own
  coordinate display produce.
- Distance and bearing are spherical (mean Earth radius), accurate to ~0.3 %.
- If the project CRS is local/unknown, dropping a pin reports that it could not
  convert the map centre to WGS 84 instead of showing wrong numbers.

## Development

```powershell
node test/coords.test.js        # formatting + zone/geodesy unit tests (37 assertions)
.\build.ps1 -Version 1.1.0      # -> dist/coord-readout-v1.2.0.zip
& "$env:LOCALAPPDATA\Programs\Python\Python313\Lib\site-packages\PySide6\qmllint.exe" main.qml qml\CoordReadoutDialog.qml
```

`qmllint` lives in PySide6 on this machine. Expect "Failed to import
org.qfield.core" and "Unqualified access" warnings — inherent to QField plugins.

### Layout

| Path | Purpose |
|---|---|
| `main.qml` | toolbar button, registration retry, lazy dialog loader |
| `qml/CoordReadoutDialog.qml` | readout panel + GNSS / pin logic |
| `js/coords.js` | DMS / DD / grid formatting, PTM & UTM zone selection, distance/bearing |
| `test/coords.test.js` | Node harness for `js/coords.js` |
| `build.ps1` | zip builder, `main.qml` at archive root |
| `metadata.txt` | QGIS-style `[general]` manifest (as QField expects) |
