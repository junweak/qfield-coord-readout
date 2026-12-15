# Progress

## Done

- 2026-12-15 — v1.3.0: surveying additions (GNSS quality, bearings/offsets, γ & k, target/convert card, clipboard stamp)
  - **GNSS quality strip**: under the "My location" card header, a line built
    from `iface.positioning().positionInformation` shows the fix/quality
    description (`qualityDescription`, falling back to `fixStatusDescription`),
    satellites used, HDOP, elevation with vertical accuracy when valid, and
    `stale` when the fix timestamp (`utcDateTime.getTime()` vs now) is older
    than 30 s. Amber/warning text colour when horizontal accuracy is worse than
    5.0 m or the fix is stale. Properties: `gnssInfo`, `gnssQuality`, `myWarn`
    bool, `accuracyWarnMetres` 5.0, `staleWarnSeconds` 30.
  - **Survey bearing formats + offsets**: the pin → my location delta now shows
    grid distance (3 dp metres / km), azimuth DMS (seconds 3 dp), quadrant
    bearing (e.g. `S 54°28'04.080" E`), and ΔE / ΔN in the active grid (PRS 92
    PTM zone chosen from longitude, else WGS 84 UTM) with grid label. Computed
    from the two points reprojected into that grid (`atan2(ΔE, ΔN)` for the grid
    azimuth). While picking, the slim bottom bar also shows the live centre
    coordinate plus `To target: distance · Az … · quadrant bearing` from the
    live GNSS position to the centre target.
  - **Grid convergence γ and scale factor k**: each readout (My location, Pin,
    Target) gains two rows next to the grid rows: `γ / k · UTM 51N` and
    `γ / k · PTM Z<n>` showing signed convergence DMS (seconds 3 dp) and scale
    factor 6 dp, e.g. `γ +0°02'30.000"  ·  k 0.999950`. Computed in pure JS
    (`js/coords.js`, Transverse Mercator Redfearn series): PRS 92 PTM zones 1–5
    (EPSG:3121–3125) use Clarke 1866, k0 = 0.99995, CM = 117 + 2*(zone-1) =
    117/119/121/123/125°E; WGS 84 UTM uses WGS 84 ellipsoid, k0 = 0.9996,
    CM = 6*zone-183, EPSG 326xx/327xx. Convergence convention: signed degrees,
    positive when grid north lies east of true north; true azimuth = grid
    azimuth + convergence. Verified against PROJ 9.8.1 (`proj -V` and
    `proj +proj=tmerc`): pure TM projection matched to ~0.001 m worst case
    (sub-mm typical), γ within ~1e-7 deg, k within ~1e-8.
  - **Target / convert card**: third card in the panel with a coordinate
    `TextField`, CRS `ComboBox` and `Go` button. Options: `Geographic WGS 84
    (DMS / DD)`, `PRS 92 PTM Zone 1`–`Zone 5`, `WGS 84 UTM 51N`; default chosen
    on open from the map centre's longitude (PTM zone 1–5, else UTM 51N) until
    the user picks one manually. Geographic input accepts DD pairs
    (`9.1283675, 125.5392933`) and DMS pairs (`9°07'42.123"N 125°32'21.456"E`,
    `N 9°07'42.123" E 125°32'21.456"`, etc.) via `Coords.parseLatLon`; grid
    input accepts `E N`, `E … N …`, `N … E …` (label-aware) via
    `Coords.parseGridPair`, then converts EPSG → WGS 84 with
    `GeometryUtils.reprojectPoint`. On success: target rows show all formats
    (WGS 84 + PRS 92 DMS/DD, UTM and PTM grids, γ/k), a session-only `COORD
    Target` memory layer (one WGS 84 point) is added to the map, and a live
    line shows distance / azimuth / quadrant bearing / ΔE / ΔN from your
    position to the target. Buttons: `Go`, `Copy target`, `Use as pin`
    (transfers target coordinates + marker to `COORD Pin`, removes the target
    marker), `Clear` (removes target + its marker layer). Invalid input reports
    an error in the status line. No files are written.
  - **Clipboard stamp**: copied blocks now end with a blank line and a stamp:
    local timestamp `YYYY-MM-DD HH:MM:SS`. "Copy my location" adds horizontal
    accuracy in metres (3 dp) and the fix quality description when available
    (e.g. `±0.030 m · RTK fixed`). Pin block carries the pin capture timestamp
    (stored as `pinStamp` when the pin was finalised); Target block carries the
    target timestamp. `COORD Pin` and new `COORD Target` are session-only memory
    layers, never saved to the project.
  - **JS API** (`js/coords.js`): added `formatAngleDms`,
    `formatConvergenceSigned`, `formatAzimuthDms`, `formatQuadrantBearing`,
    `formatDistance3`, `formatScaleFactor`, `parseDms`, `parseLatLon`,
    `parseGridPair`, `tmProject`, `convergenceDeg`, `scaleFactor`,
    `utmConvergenceScale`, `ptmConvergenceScale`.
  - Tests: 212 assertions (was 37). Source-verified only — not yet run on a
    device.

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
  `https://github.com/junweak/qfield-coord-readout/releases/latest/download/coord-readout-v1.3.0.zip`,
  enable it, check the COORD button opens the panel.
- Verify v1.3.0 on device: GNSS quality strip (quality description with
  `fixStatusDescription` fallback, satellites, HDOP, elevation + vertical
  accuracy, `stale` after 30 s, amber warning when hacc > 5.0 m or stale);
  pin → my location grid distance / azimuth DMS / quadrant bearing / ΔE / ΔN,
  and the pick-bar live centre coordinate + `To target:` line; γ/k rows
  (`γ / k · UTM 51N`, `γ / k · PTM Z<n>`); Target / convert card (default CRS
  from map-centre longitude, DD/DMS/grid parsing, `COORD Target` marker,
  live line to target, `Use as pin`, `Clear`, invalid-input status); clipboard
  stamp with local timestamp, accuracy + fix quality and pin/target timestamps.
- Also re-verify on device: `Drop pin…` centre target and slim bar with the map
  still pan/zoom-able; OK captures the map centre and adds the `COORD Pin`
  marker; Cancel keeps the old pin; panel is compact (bottom anchored, content
  height) and follows QField light/dark appearance.
- Verify `GeometryUtils.reprojectPoint` returns a `QgsPoint` whose `x`/`y`
  read correctly in QML on QField 4.x (code accepts both `.x` property and
  `.x()` method).
- Optional: manual PTM/UTM zone override dropdown for the readout.

## Known bugs

- Not yet run on a device (v1.3.0 source-verified only). The APIs used
  (`GeometryUtils.reprojectPoint`,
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
