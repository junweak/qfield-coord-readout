# Coord Readout — QField plugin

App-wide QField plugin (QML + JS only, no Python). Panel showing DMS, DD and grid coordinates of
the live GNSS position, a pin at the map centre and a typed target, in WGS 84 and PRS 92, plus
GNSS quality, survey bearings/offsets, γ/k and a clipboard stamp. Readout only: no files, no
network; only session-only memory layers `COORD Pin` and `COORD Target` (never saved).

## Stack

- QField 4.x plugin framework: `iface`, `qgisProject`, `GeometryUtils`, `CoordinateReferenceSystemUtils` from `import org.qfield.core 1.0`
- `iface.positioning()` → `active`, `positionInformation.latitude/longitude`, `latitudeValid`,
  `longitudeValid`, `hacc`, `haccValid`; quality strip also reads `qualityDescription` (fallback
  `fixStatusDescription`), satellites used, HDOP, elevation/vertical accuracy when valid, and
  `utcDateTime` (stale > 30 s)
- `GeometryUtils.reprojectPoint(point, sourceCrs, destCrs)`, `GeometryUtils.point(lon, lat)`,
  `CoordinateReferenceSystemUtils.wgs84Crs()` / `.fromDescription("EPSG:…")`
- `mapCanvas.mapSettings.getCenter(true)` / `.center` / `.destinationCrs` for the pin
  (map CRS → WGS 84 via `reprojectPoint`)
- Qt Quick Controls only (plain `Button`/`Label`/`Rectangle`), no QField GUI types

## Commands

```powershell
node test/coords.test.js                                  # 212 assertions, no deps
.\build.ps1 -Version 1.3.0                                # -> dist/coord-readout-v1.3.0.zip
& "$env:LOCALAPPDATA\Programs\Python\Python313\Lib\site-packages\PySide6\qmllint.exe" main.qml qml\CoordReadoutDialog.qml
```

`qmllint` lives in PySide6 on this machine. Expect "Failed to import org.qfield.core" and
"Unqualified access" warnings — inherent to QField plugins.

## Layout

| Path | Purpose |
|---|---|
| `main.qml` | COORD toolbar button, dialog loader, registration retry |
| `qml/CoordReadoutDialog.qml` | panel UI + GNSS polling + pin/target capture + clipboard |
| `js/coords.js` | pure formatting / parsing / zones / Redfearn TM (γ/k) |
| `test/coords.test.js` | Node harness for `js/coords.js` |
| `build.ps1` | zip builder, `main.qml` at archive root |
| `metadata.txt` | QGIS-style `[general]` manifest |

## Conventions

- Formatting: **DD 7 dp, DMS seconds 3 dp, grid 3 dp** with thousands separators; distances 3 dp
  (m/km), grid azimuth DMS, quadrant bearing (`S 54°28'04.080" E`), signed convergence DMS
  (`γ +0°02'30.000"`), scale factor 6 dp (`k 0.999950`).
- GNSS quality strip: `gnssInfo`, `gnssQuality`, `myWarn` bool, `accuracyWarnMetres` 5.0,
  `staleWarnSeconds` 30; amber/warning text when hacc > 5.0 m or fix timestamp
  (`utcDateTime.getTime()` vs now) > 30 s.
- Geographic datum default EPSG:4684 (PRS 92); PRS 92 PTM zones from longitude (EPSG:3121–3125,
  116–126°E bands); WGS 84 UTM zone from longitude (EPSG:326xx / 327xx).
- Survey delta (pin → me; picking bar GNSS → centre target): grid distance, azimuth DMS, quadrant
  bearing, ΔE/ΔN + grid label, from points reprojected into the active grid (`atan2(ΔE, ΔN)` =
  grid azimuth). Picking bar also shows live centre coordinate and
  `To target: distance · Az … · quadrant bearing`; map stays fully movable.
- JS API (`js/coords.js`): formatting `formatAngleDms`, `formatConvergenceSigned`,
  `formatAzimuthDms`, `formatQuadrantBearing`, `formatDistance3`, `formatScaleFactor`; parsing
  `parseDms`, `parseLatLon`, `parseGridPair`; TM/geodesy `tmProject`, `convergenceDeg`,
  `scaleFactor`, `utmConvergenceScale`, `ptmConvergenceScale`.
- γ/k (pure JS, Redfearn TM) rows: `γ / k · UTM 51N`, `γ / k · PTM Z<n>` next to grids on My
  location, Pin, Target. PTM zones 1–5 (EPSG:3121–3125): Clarke 1866, k0 0.99995, CM =
  117 + 2*(zone-1) = 117/119/121/123/125°E; WGS 84 UTM: WGS 84 ellipsoid, k0 0.9996,
  CM 6*zone-183, EPSG 326xx/327xx. Convergence signed degrees, positive when grid north lies
  east of true north; true azimuth = grid azimuth + convergence. Verified vs PROJ 9.8.1
  (`proj -V`, `proj +proj=tmerc`): TM ~0.001 m worst case (sub-mm typical), γ ~1e-7°, k ~1e-8.
- Target / convert card: coordinate field + CRS combo (`Geographic WGS 84 (DMS / DD)`,
  `PRS 92 PTM Zone 1`–`Zone 5`, `WGS 84 UTM 51N`; default from map-centre longitude until
  manually picked), `Go`, `Copy target`, `Use as pin`, `Clear`. Geographic DD/DMS via
  `parseLatLon`; grid `E N` / `E … N …` / `N … E …` (label-aware) via `parseGridPair`, then
  EPSG → WGS 84 with `GeometryUtils.reprojectPoint`. Success adds session-only `COORD Target`
  (one WGS 84 point); `Use as pin` moves it to `COORD Pin` and removes the target marker;
  `Clear` removes target + marker. Invalid input reports an error in the status line; no files.
- Clipboard stamp: blocks end with blank line + local timestamp `YYYY-MM-DD HH:MM:SS`;
  "Copy my location" adds hacc (3 dp) + fix quality when available (e.g. `±0.030 m · RTK fixed`);
  pin uses `pinStamp`, target its target timestamp.
- `js/*.js` start with `.pragma library` and contain only function declarations — the Node test harness strips line 1 and evaluates the file.
- `metadata.txt` keeps the QGIS-style `[general]` section (matches the working DXF Overlay plugin).
- Plugin zip: `main.qml` at archive root; install dir name is derived from the zip filename (`coord-readout` from `coord-readout-v1.0.0.zip`).

## Don'ts

- Don't use `QfToolButton`, `Theme`, or `org.qfield.gui` — those imports break between QField
  releases; the toolbar button is a plain `Rectangle`.
- Don't call methods on `QgsCoordinateReferenceSystem` from QML (none are Q_INVOKABLE); pass CRS
  value types straight to `GeometryUtils`.
- Don't cover the map with a tap catcher for the pin — the pin is the map centre, leaving
  QField's own gestures untouched. Picking mode (`picking == true`) must keep the map fully
  movable: transparent full-screen overlay (no dim), readout card hidden, only the centre target,
  a slim bottom bar with Cancel/OK, live map-centre coordinates and the live target delta line.
  OK calls `dropPin()` to capture; Cancel must not touch the existing pin.
- Don't write to the project or request file/storage access — this plugin is a pure readout.
  The only layers it may create are the session-only `COORD Pin` and `COORD Target` memory layers
  (removed on Clear, target moved on Use as pin, never saved): keep it that way.
- Theme colours come from `detectDarkTheme()`: `Application.styleHints.colorScheme` first
  (mirrors QField's light/dark appearance), then `platformUtilities.isSystemDarkTheme()`. Don't
  import `org.qfield.gui`/`QfTheme` for colours; use the theme `color` properties on the overlay
  (`cardColor`, `textColor`, ...); transparency rules still apply.
- Don't format coordinates with locale-dependent `toLocaleString`; the manual grouping in
  `js/coords.js` is deliberate so output is identical everywhere.
