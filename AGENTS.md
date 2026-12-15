# Coord Readout — QField plugin

App-wide QField plugin (QML + JS only, no Python). Panel showing DMS, DD and
grid coordinates of the live GNSS position and of a pin at the map centre, in
WGS 84 and PRS 92. Readout only: no files, no network; the pin is also shown
as a session-only `COORD Pin` memory layer (never saved).

## Stack

- QField 4.x plugin framework: `iface`, `qgisProject`, `GeometryUtils`,
  `CoordinateReferenceSystemUtils` from `import org.qfield.core 1.0`
- `iface.positioning()` → `active`, `positionInformation.latitude/longitude`,
  `latitudeValid`, `longitudeValid`, `hacc`, `haccValid`
- `GeometryUtils.reprojectPoint(point, sourceCrs, destCrs)`,
  `GeometryUtils.point(lon, lat)`,
  `CoordinateReferenceSystemUtils.wgs84Crs()` / `.fromDescription("EPSG:…")`
- `mapCanvas.mapSettings.getCenter(true)` / `.center` / `.destinationCrs`
  for the pin (map CRS → WGS 84 via `reprojectPoint`)
- Qt Quick Controls only (plain `Button`/`Label`/`Rectangle`), no QField GUI
  types

## Commands

```powershell
node test/coords.test.js                                  # 37 assertions, no deps
.\build.ps1 -Version 1.2.0                                # -> dist/coord-readout-v1.2.0.zip
& "$env:LOCALAPPDATA\Programs\Python\Python313\Lib\site-packages\PySide6\qmllint.exe" main.qml qml\CoordReadoutDialog.qml
```

`qmllint` lives in PySide6 on this machine. Expect "Failed to import
org.qfield.core" and "Unqualified access" warnings — inherent to QField plugins.

## Layout

| Path | Purpose |
|---|---|
| `main.qml` | COORD toolbar button, dialog loader, registration retry |
| `qml/CoordReadoutDialog.qml` | panel UI + GNSS polling + pin capture + clipboard |
| `js/coords.js` | pure formatting / zone / geodesy functions |
| `test/coords.test.js` | Node harness for `js/coords.js` |
| `build.ps1` | zip builder, `main.qml` at archive root |
| `metadata.txt` | QGIS-style `[general]` manifest |

## Conventions

- Coordinate formatting: **DD 7 decimals, DMS seconds 3 decimals, grid 3
  decimals** with thousands separators (`js/coords.js`).
- Geographic datum default EPSG:4684 (PRS 92); PRS 92 PTM grid zones from
  longitude (EPSG:3121–3125, 116–126°E bands); WGS 84 UTM grid zone from
  longitude (EPSG:326xx / 327xx).
- `js/*.js` start with `.pragma library` and contain only function
  declarations — the Node test harness strips line 1 and evaluates the file.
- `metadata.txt` keeps the QGIS-style `[general]` section (matches the working
  DXF Overlay plugin).
- Plugin zip: `main.qml` at archive root; install dir name is derived from the
  zip filename (`coord-readout` from `coord-readout-v1.0.0.zip`).

## Don'ts

- Don't use `QfToolButton`, `Theme`, or `org.qfield.gui` — those imports break
  between QField releases; the toolbar button is a plain `Rectangle`.
- Don't call methods on `QgsCoordinateReferenceSystem` from QML (none are
  Q_INVOKABLE); pass CRS value types straight to `GeometryUtils`.
- Don't cover the map with a tap catcher for the pin — the pin is the map
  centre, which leaves QField's own gestures untouched. Picking mode
  (`picking == true`) must keep the map fully movable: transparent full-screen
  overlay (no dim), readout card hidden, only the centre target, a slim bottom
  bar with Cancel/OK, and live map-centre coordinates. OK calls `dropPin()` to
  capture; Cancel must not touch the existing pin.
- Don't write to the project or request file/storage access — this plugin is a
  pure readout. The only layer it may create is the session-only `COORD Pin`
  memory layer (removed on Clear, never saved): keep it that way.
- Theme colours come from `detectDarkTheme()`: `Application.styleHints.colorScheme`
  first (mirrors QField's light/dark appearance), then
  `platformUtilities.isSystemDarkTheme()`. Don't import `org.qfield.gui`/`QfTheme`
  for colours; use the theme `color` properties on the overlay (`cardColor`,
  `textColor`, ...).
- Don't format coordinates with locale-dependent `toLocaleString`; the manual
  grouping in `js/coords.js` is deliberate so output is identical everywhere.
