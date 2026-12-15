# Progress

## Done

- 2026-12-15 — v1.2.0: centre-target picking with OK, compact bottom panel
  - **Complaint**: the panel covered most of the display and the pin was
    captured immediately at the map centre with no chance to fine-position.
  - **Two-step pin placement**: `Drop pin…` (`startPicking()`) shows a
    ring + crosshair target at the map centre (`coordinateToScreen(getCenter(true))`
    mapped into the overlay via `mapCanvas.mapToItem(overlay, x, y)`, refreshed
    each tick), hides the readout card and the dim, and shows only a slim
    bottom bar with live WGS 84 DD of the map centre and **Cancel / OK**.
    The map stays fully movable: transparent full-screen overlay, no tap
    catcher, no dim. `OK` (`confirmPin()`) sets `picking = false` and calls
    `dropPin()` which captures the current map centre, builds the rows and
    adds the `COORD Pin` marker layer. `Cancel` leaves the previous pin
    untouched. `hide()`/`show()` also cancel picking. `tick()` refreshes
    theme + GNSS + pending centre.
  - **Compact panel**: card is bottom-anchored (`bottomMargin: 16`), width
    min(max(w-24, 280), 400), height = content (`inner.implicitHeight + 24`)
    instead of fixed up-to-720; inner list in a ScrollView capped at 55% of
    the screen height; smaller paddings, fonts and buttons; row label width
    112. The map above stays visible/touchable.
  - Tests unchanged (37). qmllint clean apart from expected warnings.

- 2026-12-15 — v1.1.0: visible pin + theme-aware translucent panel
  - **Pin marker on the map**: `dropPin()` now adds a session-only memory
    layer `COORD Pin` (one point feature, WGS 84) via
    `LayerUtils.memoryLayerFromJsonString` + `ProjectUtils.addMapLayer`, so
    the pin is visible while panning/zooming and with the dialog closed.
    `clearPin()` removes it (by layer name lookup, never a stale layer
    reference, so project reloads cannot leave a dangling pointer).
    `dropPin()` re-adds by replacing the old `COORD Pin` layer first.
  - **Theme-aware, slightly transparent dialog**: `detectDarkTheme()` reads
    `Application.styleHints.colorScheme` (QField sets it from its own
    light/dark appearance, including forced choices) and falls back to
    `platformUtilities.isSystemDarkTheme()`. Card and inner panels use
    alpha-0.90 / 0.78–0.07 colours that follow the theme; all text colours
    switched from hard-coded hex to overlay theme properties
    (`cardColor`, `cardBorderColor`, `panelColor`, `panelBorderColor`,
    `textColor`, `secondaryTextColor`, `mutedTextColor`, `faintTextColor`).
    Re-checked while the panel is open (on every GNSS refresh tick).
  - Tests unchanged: 37 assertions passing. qmllint clean (only expected
    org.qfield.core / unqualified warnings).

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
  `https://github.com/junweak/qfield-coord-readout/releases/latest/download/coord-readout-v1.2.0.zip`,
  enable it, check the COORD button opens the panel.
- Verify v1.2.0 on device: `Drop pin…` shows the centre target and slim bar
  with the map still pan/zoom-able; OK captures the map centre and adds the
  `COORD Pin` marker; Cancel keeps the old pin; panel is compact (bottom
  anchored, content height) and follows QField light/dark appearance.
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
