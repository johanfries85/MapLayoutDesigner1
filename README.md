# Map Layout Designer

## Analyse layout geometry

Run `npm.cmd run analyse_layout_geometry` and open http://127.0.0.1:4178.
This tool needs no generated files or sibling repositories. The seed determines
the title aspect ratio. Try 1, 12, 123 and 1234 to compare title lengths.

The four plots show the polygon width W, depth D and the two legs A and B
of the removed triangle in local corner coordinates. Drag across a plot or
adjust H to inspect a sample. The default model fits each parameter separately.
It keeps one line for maximum absolute errors up to 1 m. Otherwise it chooses
the split with the lowest total squared error, with at least two samples per
line. HLim is midway between adjacent samples. Use the first line below HLim
and the second at or above it. Jumps are allowed. A single line uses Infinity
for HLim and zero for both second coefficients. Choose **Single line** for
comparison. Select a matrix cell to jump to the largest
sampled discrepancy for that configuration. Linear fits use 501 equally
spaced samples over the 1,000–1,250 m title width range. The reported maxima
apply to these samples and are not bounds between samples. The fitted
polygons used for course evaluation come from the saved piecewise fits.

## Test the final course map

Run `npm.cmd run test_get_course_map` and open http://127.0.0.1:4177.
The page displays the A3 SVG returned by `get_course_map()`. Change either
seed with the arrows or enter a number and press Enter. Changing just the
course reuses the map. The input files are kept in `tmp_dir/final`.

## Evaluate layout configurations

With the dependencies and sibling repositories described below, run
`npm.cmd run test_evaluate_layout_configurations` in PowerShell and open
http://127.0.0.1:4176. This preview generates maps in `tmp_dir/evaluation`.
Changing the course seed reuses the loaded boulders. Changing either margin
reuses both the map and course. Course clearance starts at 400 m and the
frame margin starts at 42 m.

Select a cell to preview its optimized title height H. The second line
shows the minimum course clearance at that height in metres. Orange outlines
mark the greatest feasible clearance, with the first such layout selected.
Infeasible cells show the best sampled clearance across allowed heights.
No fit means no permitted height fits the frame.
Clearance is the shortest distance from any course point or connecting leg
to the boulder removal area. G3 and the two layout bounds form a rectangle.
The diagonal removes the largest empty triangle at its inward corner.
The removal area includes the polygon and a buffer around it of 0.57 H
for Vertical, 0.39 H for Horizontal and 0.36 H for Intermediate. The course
margin is measured from the outside of this buffer at each candidate height.

The saved fits use reference rectangles for supporting text and the logo,
so actual artwork may differ slightly from the evaluated bounds. The design
tool measures the rendered artwork.
The evaluator checks heights from largest to smallest at intervals of at
most 0.02 m and refines the first feasible boundary by bisection. A narrower
isolated feasible interval can fall between samples.

## Design layout configurations

**Development reminder** — Map generation is temporarily disabled. The preview
and command line reuse the saved boulders in tmp_dir. Set `regenerateMap` to
`true` in design_layout_configurations.mjs and restart after layout development or
when starting without saved boulders. The map controls below then become active.

With Node.js 22 or newer, run npm ci once, then npm run design_layout_configurations and open
http://127.0.0.1:4175. The preview generates automatically on page load and
refresh. Generate map creates new boulders and applies the current course seed.
Generate course reuses the loaded boulders, even if the map seed field has
been edited. Previous and Next step the corresponding seed and generate immediately.
Stop the server with Ctrl+C. For a single run use node design_layout_configurations.mjs 1 2.
Run npm test for independent unit tests.

The interactive script imports exportMap and exportCourse from these locations
relative to this repository. Only the script needs the sibling repositories.

- ../../map_generators/BoulderForestGenerator1/map_generation/exportMap.js
- ../../course_setters/CourseSetter1/exportCourse.mjs

Map generation writes boulders.csv and boulders_metadata.json in the ignored
tmp_dir directory. Course generation only replaces course_points.csv and
course_points_metadata.json.
The test script previews the SVG in the browser without saving the SVG or layout metadata.

~~~js
import { get_course_map } from './get_course_map.mjs'
import { resolve } from 'node:path'
const { svg, metaData } = get_course_map(
  'tmp_dir/boulders.csv', 'tmp_dir/boulders_metadata.json',
  'tmp_dir/course_points.csv', 'tmp_dir/course_points_metadata.json',
  resolve('tmp_dir/lostandfound_logo.png'),
  'Course of the day ' + new Date().toLocaleDateString('sv-SE'),
  '#dd5400'
)
~~~

The optional fifth argument is the path to a PNG logo. The sixth argument,
`courseName`, is stored in `metaData.course_name` and defaults to an empty string.
The preview uses the local date in YYYY-MM-DD format. The course name and
length appear together in course purple at 13 pt. The length sums
straight legs between successive final course points in metres. The label
rounds to the nearest metre and `metaData.course_length_m` retains full precision.
The optional seventh argument is the map layout color. The eighth argument,
`courseLayoutMargin`, sets the minimum course clearance in metres and defaults to 400.
Pass `undefined` for the color to use the default orange with a custom margin.
The preview
automatically uses `tmp_dir/lostandfound_logo.png` when present.
The SVG embeds the PNG at its original aspect ratio, 50 mm wide.

For maps with a generation seed, `get_course_map()` evaluates all 12 configurations
using the requested course margin and a 42 m frame margin. It selects the largest
feasible title height, then the greatest minimum clearance for equal heights.
Exact ties retain evaluation order. The evaluation preview independently
selects by clearance first. If no configuration is feasible, the public
renderer throws an error. Seedless inputs retain the legacy rendering path.

`metaData.layout_configuration` records the selected configuration, goodness
number and minimum distance. `metaData.layout_boxes_mm` contains its reference
rectangles in page millimetres. The final map excludes boulders whose centres
are outside G3 or inside or on the selected layout's buffered corner polygon.
The evaluator assumes the standard logo and text sizes. Unusually long
course names or credits can extend outside their reference rectangles.

The explanation and all three credits are unboxed.
All three credits use dark gray (`#666666`). Each line
shows the generator name and first seven characters of its Git revision.
The map and course lines also show their seeds. The layout metadata stores
the full revision in `generation.git_commit_hash` when Git is available.
Restart the preview after committing to pick up a new layout revision.
The preview records the CourseSetter1 revision
in the course metadata at generation time if the exporter omits it.
Missing generation details omit only the affected line.

The function reads x,y CSV coordinates in metres and checks the metadata
map_id pair. It returns an SVG string and layout metadata without writing files.
The A3 sheet is centred on (0, 0) at 1:10,000 with positive y pointing north.
It covers 2970 by 4200 metres when isPortraitOrientation is true and 4200 by
2970 metres otherwise. The SVG excludes boulders whose centres fall outside
G3 (42 m inside the A3 outline by default) or inside the selected map information region, including its
boundary. The preview checkbox shows or hides those boulders in red without
regenerating the map. Coordinates remain relative to the sheet. The first
course point is the start triangle and the last is the double-circle finish.
All course symbols, numbers and connecting lines use purple (`#A626FF`) independently of the map layout color.
The start is an equilateral triangle with 90 m sides pointing along the first leg.
Control rings measure 75 m across and the finish rings measure 60 m and 90 m.
Symbols and legs use a 5.2 m stroke. Each leg stops 10 m from the stroke
centreline at each end, using the start tip and the outer finish ring.

Control numbers start 108 m from the control centre on the outside bisector,
or to the left of straight legs. Upright digits use Arial at 85.725 map units
and are rendered as SVG paths. Arimo is the fallback when Windows Arial is
unavailable. If a number overlaps
or comes within 20 m of a visible boulder edge, the renderer finds the nearest
translation on a 0.01 m grid that clears all such edges by at least 20 m and
keeps the ink at least 30 m from its control centre. If no move shorter than
50 m qualifies, it keeps the initial position. The A3 and map information
outlines can be toggled independently.
The frame, ruler, title and north arrow share the Map layout color, orange (`#dd5400`) by default.
Pass `'#335577'` as the seventh argument to `get_course_map` to
choose a different color for one map. White ruler segments stay white.
The preview dropdown also offers the seven MATLAB gem colors (R2025a onward).
The frame extends 25 m outward from G3 with rounded outer corners.
Hiding G3 leaves the frame visible. Print at actual size.

The G1–G3 margin slider adjusts all four sides from 25 to 250 m in 1 m steps
using the saved map and course. The public renderer uses a fixed 42 m frame margin.
The separate Setup 2 evaluation preview starts with a 400 m course margin.
G2 shows the original reserved area and still controls boulder exclusion.
The layout area replaces each G2 edge shared with G1 by the corresponding
G3 edge. Its bounds in metres are recorded in layout_area_m.
G8 and G9 reserve 1,000 m for the center segment when possible and split
the remaining width equally, up to 130 m per side. Their
shared slider adjusts both outer widths equally and preserves the proportions
when the layout area changes. The readout shows the widths in metres.
**Restore defaults** resets the layout choice, sliders, color and visibility controls
while keeping the current map and course.
In **Vertical**, the 1 km ruler and north arrow share the title edge nearest the map's
vertical centerline. A centered title uses its left edge.
Its top stroke sits 130 m below the bottom of the title. It remains visible
when the guides are hidden. Slider adjustments affect the browser preview only.

In this arrangement the N starts 210 m below the bottom edge of the ruler bar. The arrow's visible
height equals the distance from that edge to the top of the title's capital B.
The arrow appears when both the ruler and title are present.

The preview's **Layout** menu defaults to **Automatic**. It uses **Horizontal, both sides**
when the group fits between G8 and G9 and **Vertical** otherwise. Both sides places
the arrow on the side facing the map center. **Horizontal, right side only** always
places it on the right. The arrow sits 130 m beside the title and ruler and spans
from the top of the B to the bottom of the ruler bar. Forced horizontal layouts
can use the outer margins and show a warning if the group exceeds the layout width.
These choices affect only the browser preview. The generated SVG remains vertical.

The title uses the map generation seed and the Map layout color. It uses
Segoe UI Bold from Windows when available and Arimo Bold otherwise. Right-hand corners
align the title to G9. All others start at G8. Vertical strips use the top corner on their own side.
Horizontal strips use the left corner on their own edge. The title spans the distance from G8
to G9 up to a maximum width of 1,250 m.
When the reserved area touches the top of G1, the title's top gap from G3
matches the outer segment width when space allows.

# Separate GeoJSON prototype
Use Node.js 22 or newer. No packages to install.

    npm run example
    npm test
    node cli.js examples/map.geojson examples/course.geojson output/my-map

The last argument is a filename prefix. Existing .svg and .layout.json outputs
with that prefix are replaced. Open the SVG in a browser or vector editor.
Print on A4 at 100% to preserve the nominal scale.

## Inputs

Use GeoJSON with WGS84 [longitude, latitude] coordinates in degrees.
See examples/ for a fictional course and map.

- Map is a FeatureCollection. Set properties.kind to forest or water for
  Polygon features (holes supported), road or trail for LineString features.
- Course is one LineString Feature. Set properties.name for the heading.
  Every vertex is a checkpoint, joined by straight lines in order.
  Repeat the start at the end for a loop. A dense GPS track needs simplification
  to checkpoints first.

## Layout

The course determines the extent. The map is clipped to the frame, so provide
enough surrounding features for context. North is up. The local equirectangular
approximation is intended for small areas away from poles and the antimeridian.
Nearby checkpoint labels can overlap.

The JSON sidecar records the page and frame in millimetres from the upper left,
layer IDs in painting order, scale denominator and projected course points.
For each axis, page coordinate = origin + (geographic coordinate - center) * factor
using the corresponding projection array entries. Latitude has a negative factor.
SVG positions are rounded to 0.001 mm. Colours and stroke styles live in layout.js.


### Layout configuration parameters

The standalone Node.js evaluator needs only `evaluate_layout_configurations.mjs`
and `layout_configuration_parameters.json` in the same directory.
`evaluate_layout_configurations(pointSequence, courseLayoutMargin, title, isLandscape, frameMargin)`
returns all 12 results. The caller chooses a winner. The title must be exactly
`Boulder Forest ` followed by an integer from 1 through 9999 without leading zeros.
An invalid prefix raises TypeError and an invalid number raises RangeError.
The evaluator uses the stored title proportions regardless of installed fonts.

Run `npm.cmd run generate_layout_configuration_parameters` with Segoe UI Bold installed to rebuild
`layout_configuration_parameters.json`. The generator checks the title aspect ratio of every
Boulder Forest seed from 1 through 9999. Use `groups[representativeSeed(seed)]` with
`representativeSeed` from `evaluate_layout_configurations.mjs`. For example, seeds 103 and 973
share group 103. Each group contains the title width-to-height ratio (`aspect`) and 12 configurations.

For title height H between 1000/aspect and 1250/aspect metres, evaluate each of W, D, A, B and R
as `H < HLim ? a1*H+b1 : a2*H+b2`. A single line uses HLim = 99999999 and a2 = b2 = 0.
From the inner frame corner, with both axes pointing inward, the vertices are
(0,0), (W,0), (W,D−B), (W−A,D), (0,D). Buffer by R metres.
The evaluator and final boulder clearing use the same fitted area. Frame containment
uses the supporting lines of W and D before buffering.
