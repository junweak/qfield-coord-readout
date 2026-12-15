# Coord Readout — QField plugin

Shows the coordinates of **your live GNSS position**, of a **pin dropped at
the map centre**, and of a **typed target** (stakeout + coordinate converter),
on one small panel. No files or network: it creates only session-only memory
layers and writes nothing to the project or to your survey data.

## What it shows

For each point (My location, Pin, Target), in both WGS 84 and PRS 92:

| Line | Example |
|---|---|
| WGS 84 · DMS | `9°07'42.123"N  125°32'21.456"E` |
| WGS 84 · DD | `9.1283675, 125.5392933` |
| PRS 92 · DMS | same format, PRS 92 datum (EPSG:4684) |
| PRS 92 · DD | same format, PRS 92 datum |
| Grid · WGS 84 UTM 51N | `E 513,204.567   N 1,007,845.003` |
| Grid · PRS 92 PTM Z5 | `E …   N …`, 3 decimals, thousands separated |
| `γ / k · UTM 51N` | `γ +0°02'30.000"  ·  k 0.999950` |
| `γ / k · PTM Z<n>` | signed convergence DMS (seconds 3 dp) + scale factor 6 dp |

Formatting follows the house convention: **DD 7 decimals, DMS seconds 3
decimals, grid 3 decimals** with thousands separators.

- The **grid zone is picked from longitude**: WGS 84 UTM zone from
  `floor((lon + 180) / 6) + 1`, PRS 92 PTM zone from the 116–126°E bands
  (EPSG:3121–3125). Outside PTM coverage the grid line says so.
- **My location** updates twice a second while the panel is open and shows the
  horizontal accuracy when the receiver reports it (`live · ±0.35 m`). Under
  the card header, a **GNSS quality strip** built from
  `iface.positioning().positionInformation` shows the fix/quality description
  (`qualityDescription`, falling back to `fixStatusDescription`), satellites
  used, HDOP, elevation with vertical accuracy when valid, and `stale` when
  the fix timestamp (`utcDateTime.getTime()` vs now) is older than 30 s. The
  strip turns amber when horizontal accuracy is worse than 5.0 m or the fix is
  stale.
- **Pin** is placed in two steps: press **Drop pin…** and a target (ring and
  crosshair) appears at the **map centre**; the readout panel collapses to a
  slim bar at the bottom so the map stays fully movable — pan it until the
  target is on the spot, then press **OK** to capture that centre point
  (`mapCanvas.mapSettings.getCenter(true)`). **Cancel** leaves the old pin
  untouched. While picking, the bar shows a live WGS 84 DD readout of the
  map centre plus `To target: distance · Az … · quadrant bearing` from the
  live GNSS position to the centre target. When both a pin and a fix exist,
  the panel shows the straight-line delta from the pin to you: grid distance
  (3 dp, m or km), azimuth DMS (seconds 3 dp), quadrant bearing (e.g.
  `S 54°28'04.080" E`) and ΔE / ΔN in the active grid (PRS 92 PTM zone from
  longitude, else WGS 84 UTM) with its grid label. It is computed from the two
  points reprojected into that grid (`atan2(ΔE, ΔN)` for the grid azimuth).
  The captured pin is also **shown on the map** as a marker: finalising adds
  a session-only memory layer named `COORD Pin` (one point, WGS 84), which
  stays visible while you pan, zoom and with the panel closed. **Clear**
  removes the layer. It is never saved to the project.
- **Grid convergence γ and scale factor k**: each readout gains `γ / k ·
  UTM 51N` and `γ / k · PTM Z<n>` rows next to the grid rows, showing signed
  convergence DMS (seconds 3 dp) and scale factor (6 dp), e.g.
  `γ +0°02'30.000"  ·  k 0.999950`. Computed in pure JS (`js/coords.js`,
  Transverse Mercator Redfearn series): PRS 92 PTM zones 1–5 (EPSG:3121–3125)
  use Clarke 1866, k0 = 0.99995, CM = 117 + 2*(zone-1) = 117/119/121/123/125°E;
  WGS 84 UTM uses the WGS 84 ellipsoid, k0 = 0.9996, CM = 6*zone-183, EPSG
  326xx/327xx. Convergence is signed in degrees, positive when grid north lies
  east of true north; true azimuth = grid azimuth + convergence.
- **Target / convert** card (third card): type a coordinate, pick a CRS and
  press **Go**. CRS options: `Geographic WGS 84 (DMS / DD)`, `PRS 92 PTM Zone
  1`–`Zone 5`, `WGS 84 UTM 51N`; the default is chosen on open from the map
  centre's longitude (PTM zone 1–5, else UTM 51N) until you pick one manually.
  Geographic input accepts DD pairs (`9.1283675, 125.5392933`) and DMS pairs
  (`9°07'42.123"N 125°32'21.456"E`, `N 9°07'42.123" E 125°32'21.456"`, etc.)
  via `Coords.parseLatLon`. Grid input accepts `E N`, `E … N …` or `N … E …`
  (label-aware) via `Coords.parseGridPair`, then converts EPSG → WGS 84 with
  `GeometryUtils.reprojectPoint`. On success the target rows show all formats
  (WGS 84 + PRS 92 DMS/DD, UTM and PTM grids, γ/k), a session-only `COORD
  Target` memory layer (one WGS 84 point) is added to the map, and a live line
  shows distance, azimuth, quadrant bearing and ΔE / ΔN from your position to
  the target. Buttons: **Go**, **Copy target**, **Use as pin** (transfers the
  target coordinates and marker to the `COORD Pin` layer and removes the
  target marker) and **Clear** (removes target and its marker layer). Invalid
  input reports an error in the status line. No files are written.
- **Theme-aware, slightly transparent panel** — the card and inner panels use
  ~90 % opaque colours that follow QField's dark/light appearance (via
  `Application.styleHints.colorScheme`, falling back to
  `platformUtilities.isSystemDarkTheme()`), so text stays readable in either
  theme while the map shows faintly through.
- **Copy** puts the block (one line per datum / grid) on the clipboard, ending
  with a blank line and a stamp: local timestamp `YYYY-MM-DD HH:MM:SS`.
  "Copy my location" adds horizontal accuracy in metres (3 dp) and the fix
  quality description when available (e.g. `±0.030 m · RTK fixed`); the pin
  block carries the pin capture timestamp (`pinStamp`), the target block its
  target timestamp.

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
   `https://github.com/junweak/qfield-coord-readout/releases/latest/download/coord-readout-v1.3.0.zip`
3. **Enable** the plugin in the list (installing disables it) and accept the
   prompt.

**From file:** copy `dist/coord-readout-v1.3.0.zip` to the phone and pick it in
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
4. **Target / convert** card: pick the input CRS, type a coordinate and press
   **Go** — the target formats, γ/k rows and a `COORD Target` marker appear.
   **Use as pin** moves it to the pin (`COORD Pin`); **Clear** removes the
   target and its marker; **Copy target** copies the block.
5. **Copy my location** / **Copy pin** / **Copy target** copy the formatted
   block, ending with a blank line and local timestamp stamp.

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
- The live delta (pin → you, and your position → target) is computed in the
  active grid: both points are reprojected into PRS 92 PTM (else WGS 84 UTM),
  then grid distance, azimuth, quadrant bearing and ΔE/ΔN are derived from the
  grid coordinates (`atan2(ΔE, ΔN)` for the grid azimuth).
- Grid convergence γ and scale factor k are computed in pure JS (Transverse
  Mercator Redfearn series) and verified against PROJ 9.8.1 (`proj -V` and
  `proj +proj=tmerc`): pure TM matched to ~0.001 m worst case (sub-mm typical),
  γ within ~1e-7°, k within ~1e-8. Convergence is signed in degrees, positive
  when grid north lies east of true north; true azimuth = grid azimuth +
  convergence.
- `COORD Pin` and `COORD Target` are session-only memory layers, never saved to
  the project; they are the only layers the plugin creates. The target card
  writes no files.
- If the project CRS is local/unknown, dropping a pin reports that it could not
  convert the map centre to WGS 84 instead of showing wrong numbers.

## Development

```powershell
node test/coords.test.js        # formatting, parsing, TM/γ/k + zone/geodesy unit tests (212 assertions)
.\build.ps1 -Version 1.3.0      # -> dist/coord-readout-v1.3.0.zip
& "$env:LOCALAPPDATA\Programs\Python\Python313\Lib\site-packages\PySide6\qmllint.exe" main.qml qml\CoordReadoutDialog.qml
```

`qmllint` lives in PySide6 on this machine. Expect "Failed to import
org.qfield.core" and "Unqualified access" warnings — inherent to QField plugins.

### Layout

| Path | Purpose |
|---|---|
| `main.qml` | toolbar button, registration retry, lazy dialog loader |
| `qml/CoordReadoutDialog.qml` | readout panel + GNSS / pin logic |
| `js/coords.js` | DMS / DD / grid formatting, coordinate parsing, PTM & UTM zones, distance/bearing, Redfearn TM convergence/scale |
| `test/coords.test.js` | Node harness for `js/coords.js` |
| `build.ps1` | zip builder, `main.qml` at archive root |
| `metadata.txt` | QGIS-style `[general]` manifest (as QField expects) |
