# Map Layout Designer

With Node.js 22 or newer, run npm run test_get_map_section and open
http://127.0.0.1:4175. Choose map and course seeds and click Generate layout.
Stop the server with Ctrl+C. For a single run use node test_get_map_section.mjs 1 2.
Run npm test for independent unit tests.

The interactive script imports exportMap and exportCourse from these locations
relative to this repository. Only the script needs the sibling repositories.

- ../../map_generators/BoulderForestGenerator1/map_generation/exportMap.js
- ../../course_setters/CourseSetter1/exportCourse.mjs

Each run replaces boulders.csv, boulders_metadata.json, course_points.csv, course_points_metadata.json, map_section.svg and
map_section_metadata.json in the ignored tmp_dir directory. A failed run can leave outputs
from a previous run. Use the preview only after successful generation.

~~~js
import { get_map_section } from './get_map_section.mjs'
const { svg, metaData } = get_map_section(
  'tmp_dir/boulders.csv', 'tmp_dir/boulders_metadata.json',
  'tmp_dir/course_points.csv', 'tmp_dir/course_points_metadata.json'
)
~~~

The function reads x,y CSV coordinates in metres and checks the metadata
map_id pair. It returns an SVG string and layout metadata without writing files.
The full circular map fits on A4, with positive y pointing north. The first
course point is the start triangle and the last is the double-circle finish.
Labels use fixed offsets and can overlap. Print at actual size.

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

