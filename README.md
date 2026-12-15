# Map Layout Designer

**Development reminder** — Map generation is temporarily disabled. The preview
and command line reuse the saved boulders in tmp_dir. Set `regenerateMap` to
`true` in test_get_course_map.mjs and restart after layout development or
when starting without saved boulders. The map controls below then become active.

With Node.js 22 or newer, run npm ci once, then npm run test_get_course_map and open
http://127.0.0.1:4175. The preview generates automatically on page load and
refresh. Generate map creates new boulders and applies the current course seed.
Generate course reuses the loaded boulders, even if the map seed field has
been edited. Previous and Next step the corresponding seed and generate immediately.
Stop the server with Ctrl+C. For a single run use node test_get_course_map.mjs 1 2.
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
const { svg, metaData } = get_course_map(
  'tmp_dir/boulders.csv', 'tmp_dir/boulders_metadata.json',
  'tmp_dir/course_points.csv', 'tmp_dir/course_points_metadata.json'
)
~~~

The function reads x,y CSV coordinates in metres and checks the metadata
map_id pair. It returns an SVG string and layout metadata without writing files.
The A3 sheet is centred on (0, 0) at 1:10,000 with positive y pointing north.
It covers 2970 by 4200 metres when isPortraitOrientation is true and 4200 by
2970 metres otherwise. The SVG excludes boulders whose centres fall outside
G3 (42 m inside the A3 outline by default) or inside the selected map information region, including its
boundary. The preview checkbox shows or hides those boulders in red without
regenerating the map. Coordinates remain relative to the sheet. The first
course point is the start triangle and the last is the double-circle finish.
Control numbers sit opposite the angle between adjacent legs, or to the left
of straight legs. Arimo digits are rendered as SVG paths. If a number overlaps
or comes within 20 m of a visible boulder edge, the renderer finds the nearest
translation on a 0.01 m grid that clears all such edges by at least 20 m and
keeps the ink at least 30 m from its control centre. If no move shorter than
50 m qualifies, it keeps the initial position. The A3 and map information
outlines can be toggled independently.
The frame, ruler, title and north arrow share the Map layout color, orange (`#dd5400`) by default.
Pass `{mapLayoutColor: '#335577'}` as the fifth argument to `get_course_map` to
choose a different color for one map. White ruler segments stay white.
The preview dropdown also offers the seven MATLAB gem colors (R2025a onward).
The frame extends 25 m outward from G3 with rounded outer corners.
Hiding G3 leaves the frame visible. Print at actual size.

The G1–G3 margin slider adjusts all four sides from 25 to 250 m in 1 m steps
using the saved map and course. The renderer option is `marginMetres`.
G2 shows the original reserved area and still controls boulder exclusion.
The layout area replaces each G2 edge shared with G1 by the corresponding
G3 edge. Its bounds in metres are recorded in layout_area_m.
G6 and G7 connect G8 to G9 horizontally. Their sliders show
distances from the top of the layout area and adjust to keep both ends inside its rounded corner.
When both the title and ruler are present, moving either slider moves both guides.
G8 and G9 reserve 1,000 m for the center segment when possible and split
the remaining width equally, up to 130 m per side. Their
shared slider adjusts both outer widths equally and preserves the proportions
when the layout area changes. The readout shows the widths in metres.
**Restore defaults** resets the layout sliders, color and visibility controls
while keeping the current map and course.
The 1 km ruler starts at the title's left edge with its baseline on G7.
Its top stroke sits 130 m below the bottom of the title. It remains visible
when the guides are hidden. Slider adjustments affect the browser preview only.

The upright Leg 13 north arrow aligns to the ruler end nearest the map's
vertical centerline. Equally distant ends use the left end. On the right,
the arrow starts 75 m beyond the ruler unless that would put its right edge
past the title. In that case the arrow and title share a right edge.
The N starts 210 m below the bottom edge of the ruler bar. The arrow's visible
height equals the distance from that edge to the top of the title's capital B.
The arrow appears when both the ruler and title are present.

The title uses the map generation seed and the Map layout color. It uses
Segoe UI Bold from Windows when available and Arimo Bold otherwise. Its SVG
outlines sit on G6. Reservations touching only the right of the two vertical
paper edges align the title to G9. All others start at G8. The title spans the distance from G8
to G9 up to a maximum width of 1,250 m.
When the reserved area touches the top of G1, the title's top gap from G3
matches the outer segment width when space allows. Moving either linked slider overrides this alignment
until you use **Restore defaults**.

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

