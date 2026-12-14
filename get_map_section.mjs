import { readFileSync } from 'node:fs'

function readPoints(path) {
  const [header, ...rows] = readFileSync(path, 'utf8').trim().split(/\r?\n/)
  if (header !== 'x,y' || !rows.length) throw Error('Expected x,y CSV at ' + path)
  return rows.map((row, i) => {
    const fields = row.split(',')
    if (fields.length !== 2 || fields.some(s => !s.trim() || !Number.isFinite(Number(s))))
      throw Error('Invalid coordinates at ' + path + ' line ' + (i+2))
    return fields.map(Number)
  })
}

const round = value => Number(value.toFixed(3))

export function get_map_section(mapPath, mapMetadataPath, coursePath, courseMetadataPath) {
  const map = JSON.parse(readFileSync(mapMetadataPath, 'utf8'))
  const course = JSON.parse(readFileSync(courseMetadataPath, 'utf8'))
  if (typeof map.map_id !== 'string' || !map.map_id.trim() || map.map_id !== course.map_id)
    throw Error('Map and course require matching map_id values')
  if (!Number.isSafeInteger(course.course_seed)) throw Error('Invalid course_seed')
  const boulders = readPoints(mapPath)
  const route = readPoints(coursePath)
  if (route.length < 2) throw Error('Expected at least two course points')
  const {shape, center_x, center_y, radius} = map.bounds ?? {}
  if (shape !== 'circle' || ![center_x,center_y,radius].every(Number.isFinite) || radius <= 0)
    throw Error('Expected circular map bounds')

  // Centre the full forest in a 190 mm diameter circle on A4.
  const scale = Math.ceil(2000*radius/190)
  const project = ([x,y]) => [
    round(105+(x-center_x)*1000/scale), round(151-(y-center_y)*1000/scale)
  ]
  const points = route.map(project)
  const metaData = {
    format_version: 1, map_id: map.map_id, course_seed: course.course_seed,
    page_mm: {width:210,height:297}, scale_denominator: scale,
    center_m: [center_x,center_y], center_mm: [105,151],
    axes: 'east right, north up, page origin top left',
    boulder_radius_mm: 0.39, course_points_mm: points,
    layers: ['boulders','course']
  }
  const dots = boulders.map(project).map(([x,y]) =>
    `<circle cx="${x}" cy="${y}" r="${metaData.boulder_radius_mm}"/>`).join('\n')
  const symbols = points.map(([x,y],i) => {
    const end = i === points.length-1
    const radius = end ? 3.6 : 3
    let symbol = `<circle r="${radius}"/>`
    if (end) symbol += '<circle r="2.5"/>'
    if (!i) {
      const angle = Math.atan2(points[1][1]-y,points[1][0]-x)*180/Math.PI
      symbol = `<path transform="rotate(${angle})" d="M3.6 0 L-1.8 3.118 V-3.118 Z"/>`
    }
    const label = i && !end ? `<text x="3.6" y="-2" fill="#ad126b" stroke="white" paint-order="stroke" stroke-width=".8" font-size="4" font-weight="bold">${i}</text>` : ''
    return `<g transform="translate(${x} ${y})">${symbol}${label}</g>`
  })
  const legs = points.slice(1).map(([x,y],i) => {
    const [a,b] = points[i]
    const length = Math.hypot(x-a,y-b)
    const start = i ? 3 : 3.6
    const end = i === points.length-2 ? 3.6 : 3
    if (length <= start+end) return ''
    const dx = (x-a)/length, dy = (y-b)/length
    return `<path d="M${round(a+start*dx)} ${round(b+start*dy)} L${round(x-end*dx)} ${round(y-end*dy)}"/>`
  })
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="210mm" height="297mm" viewBox="0 0 210 297" font-family="Arial,sans-serif" fill="#173c36">
<rect width="210" height="297" fill="white"/>
<text x="12" y="21" font-size="4" letter-spacing="1">ORIENTEERING</text>
<text x="12" y="37" font-size="11" font-weight="bold">Boulder Forest</text>
<text x="198" y="36" text-anchor="end" font-size="5">Course ${course.course_seed}</text>
<path d="M12 43H198 M12 259H198" stroke="#79968b" stroke-width=".4"/>
<g id="boulders" fill="#171c1b">${dots}</g>
<g id="course" fill="none" stroke="#ad126b" stroke-width=".55">${legs.join('')}${symbols.join('')}</g>
<text x="12" y="273" font-size="5">1 : ${scale}</text>
<text x="198" y="273" text-anchor="end" font-size="4">North up</text>
</svg>`
  return {svg, metaData}
}
