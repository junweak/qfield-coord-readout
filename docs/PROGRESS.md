# Progress

## Done

- 2026-12-15 — v1.0.0: Coord Readout plugin built end to end
  - New standalone QField plugin (`coord-readout`), installed alongside DXF
    Overlay, independent repo/release.
  - `js/coords.js`: DMS (seconds 3 dp, zero-padded, carry into min/deg), DD
    (7 dp), grid (3 dp, manual thousands separators), PRS 92 PTM zone (116–126°E
    bands → EPSG:3121–3125) and WGS 84 UTM zone (EPSG:326xx/327xx), spherical
    distance + bearing.
  - `qml/CoordReadoutDialog.qml`:
    - "My location" card polls `iface.positioning()` every 500 ms while open,
      shows `live · ±x.xx m`, DMS/DD for WGS 84 and PRS 92, UTM grid and PTM
      grid (zone auto-selected from longitude).
    - "Pin (map centre)" card captures `mapSettings.getCenter(true)` and
      reprojects to WGS 84; shows DMS/DD/UTM/PTM for the pin plus distance and
      bearing from pin to live location.
    - Copy buttons put a labelled block on the clipboard via an off-screen
      TextEdit; status line reports errors (no positioning, no fix, local
      project CRS).
  - `main.qml`: blue `COORD` toolbar button, registration retry, lazy dialog
    parented to `iface.mainWindow().contentItem`.
  - `test/coords.test.js`: 37 assertions passing (formatting, carry,
    hemispheres, zone selection, EPSG codes, distance, bearing).
  - `build.ps1`, `metadata.txt`, `icon.svg`, README, AGENTS.

## In progress

- Nothing.

## Next

- Install on the phone from
  `https://github.com/junweak/qfield-coord-readout/releases/latest/download/coord-readout-v1.0.0.zip`,
  enable it, check the COORD button opens the panel.
- Verify `GeometryUtils.reprojectPoint` returns a `QgsPoint` whose `x`/`y`
  read correctly in QML on QField 4.x (code accepts both `.x` property and
  `.x()` method).
- Optional: manual PTM/UTM zone override dropdown.
- Optional: elevation line (orthometric/ellipsoidal) from `positionInformation`.
- Optional: show grid convergence / scale factor for the active PTM zone.
- Optional: snap pin to a coordinate entry (type E/N, convert to DD/DMS).

## Known bugs

- Not yet run on a device. The APIs used (`GeometryUtils.reprojectPoint`,
  `CoordinateReferenceSystemUtils.wgs84Crs/fromDescription`,
  `iface.positioning()`, `mapSettings.getCenter(true)`) were verified against
  QField master source, not executed on hardware.
- Pin uses the map centre only; no tap-on-map picking by design.

## Gotchas

- `QgsCoordinateReferenceSystem` exposes no Q_INVOKABLE methods to QML; never
  call `isValid()` etc. on it. Just pass it to `GeometryUtils.reprojectPoint`.
- `QgsPoint` from `reprojectPoint`: read `x`, `y` as properties; the dialog
  helper also tolerates method form.
- `QgsQuickMapSettings.getCenter(bool handleMargins)` is a Q_INVOKABLE method;
  `.center` is also a Q_PROPERTY. Use `getCenter(true)` first, fall back to
  `center`.
- PRS 92 conversion datum handling is whatever PROJ/QGIS is configured with —
  identical to QField's own coordinate display.
- Off-screen `TextEdit` drives the clipboard (`selectAll(); copy()`); it must
  not be collapsed to `visible: false` to keep selection working reliably.
