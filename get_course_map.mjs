import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import opentype from 'opentype.js'
import { numberShape, placeNumber } from './number_placement.mjs'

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
const controlRadius = 3

function controlLabel(route,i,points,visibleMm,boulderRadius,metresPerMm) {
  const [x,y] = route[i]
  function direction([a,b]) {
    const length = Math.hypot(a-x,b-y) || 1
    return [(a-x)/length,(b-y)/length]
  }
  const [ax,ay] = direction(route[i-1])
  const [bx,by] = direction(route[i+1])
  const length = Math.hypot(ax+bx,ay+by)
  // Leg 13 uses the outer bisector, or the left normal for straight legs.
  const [dx,dy] = length < 1e-12 ? [-by,bx] : [-(ax+bx)/length,-(ay+by)/length]
  const scale = controlRadius / 37.5
  const offset = 108 * scale
  const shape = numberShape(i,85.725*scale)
  const initial = [round(dx*offset),round(-dy*offset)]
  const relative = visibleMm.map(([a,b])=>[a-points[i][0],b-points[i][1]])
  const [u,v] = placeNumber(shape,initial,relative,boulderRadius,metresPerMm)
  return `<path aria-label="${i}" transform="translate(${u} ${v})" fill="#ad126b" fill-rule="evenodd" stroke="none" d="${shape.path}"/>`
}

function guideLabels(info, project, width, height, inset) {
  function label(id,text,x,y,color) {
    return `<text id="${id}-label" x="${round(x)}" y="${round(y)}" fill="${color}" font-size="11" font-weight="bold" text-anchor="middle" dominant-baseline="central" stroke="white" stroke-width="3" paint-order="stroke">${text}</text>`
  }
  const a3 = label('a3','G1',width/2,0,'#007b96')
    + label('a3-inset','G3',width*0.75,inset,'#276c42')
  if (!info) return a3
  const [left,top] = project([info.left,info.top])
  const [right,bottom] = project([info.right,info.bottom])
  // Prefer the longest edge that does not coincide with the paper boundary.
  const horizontal = top > 0 || bottom < height
  const vertical = left > 0 || right < width
  const useHorizontal = horizontal && (!vertical || right-left >= bottom-top)
  const x = useHorizontal ? (left+right)/2 : left > 0 ? left : right
  const y = useHorizontal ? (top > 0 ? top : bottom) : (top+bottom)/2
  return a3 + label('map-information','G2',x,y,'#b26200')
}

function informationLayout(info,project,metresPerMm) {
  if (!info || info.right-info.left < 1000) return null
  const [left,top] = project([info.left,info.top])
  const [right,bottom] = project([info.right,info.bottom])
  const spacing = 1000/metresPerMm
  const travel = round(right-left-spacing)
  const middle = (top+bottom)/2
  const corner = info.roundedCorner
  const radius = corner ? round(Math.min(corner.radius/metresPerMm,right-left,bottom-top)) : 0
  const cut = radius-Math.sqrt(Math.max(0,radius**2-Math.max(0,radius-travel/2)**2))
  const start = top + (corner?.y===info.top ? cut : 0)
  const end = bottom - (corner?.y===info.bottom ? cut : 0)
  const heights = [1,2].map(n=>start+(end-start)*n/3)
  return {left,right,top,bottom,spacing,travel,middle,corner,radius,heights}
}

let titleFont
function drawTitle({left,right,travel,spacing,heights},seed) {
  if (!Number.isSafeInteger(seed)) return ''
  if (!titleFont) {
    const segoe = join(process.env.WINDIR || 'C:/Windows','Fonts','segoeuib.ttf')
    titleFont = opentype.loadSync(existsSync(segoe) ? segoe :
      fileURLToPath(import.meta.resolve('@fontsource/arimo/files/arimo-latin-700-normal.woff')))
  }
  const title = 'Boulder Forest '+seed
  const path = titleFont.getPath(title,0,0,100)
  const {x1,x2,y2} = path.getBoundingBox()
  const x = left+travel/2
  const width = right-2*x
  const scale = (width > 0 ? width : spacing)/(x2-x1)
  // Anchor the visible ink, including the overshoot below the font baseline.
  return `<g id="map-title" fill="currentColor" data-ink-width="${x2-x1}" transform="translate(${x} ${heights[0]}) scale(${scale})">
<title>${title}</title>
<path transform="translate(${-x1} ${-y2})" d="${path.toPathData(5)}"/>
</g>`
}

function drawRuler({left,spacing,travel,heights}) {
  const step = spacing/10
  const segments = [], marks = []
  for (let i=0;i<=10;i++) {
    const x = i*step
    if (i<10) segments.push(`<rect x="${x}" y="-6.5" width="${step}" height="1.9" fill="${i%2 ? 'white' : 'currentColor'}"/>`)
    marks.push(`<path d="M${x} -6.5 V-3.1" stroke="currentColor" stroke-width=".32"/>`)
    if (i<=5 || i===10) {
      const label = i===10 ? '1 km' : i===5 ? '500 m' : i*100
      marks.push(`<text x="${x}" y="0">${label}</text>`)
    }
  }
  return `<g id="ruler" transform="translate(${travel/2} ${heights[1]})">
<g transform="translate(${left} 0)" fill="currentColor" font-size="2.9" font-weight="bold" text-anchor="middle">
${segments.join('\n')}
<path d="M0 -6.5 H${spacing} M0 -4.6 H${spacing}" stroke="currentColor" stroke-width=".32"/>
${marks.join('\n')}
</g></g>`
}

function adjustableGuides(info,project,metresPerMm,layout) {
  const {left,top,bottom,spacing,travel,middle,corner,radius,heights} = layout
  const guides = ['G4','G5'].map((id,i)=>{
    const x = left+i*spacing
    const color = i ? '#983878' : '#4056bc'
    return `<g id="${id}" transform="translate(${travel/2} 0)">
<line x1="${x}" x2="${x}" y1="${top}" y2="${bottom}" stroke="${color}" stroke-width=".8"/>
<text x="${x+(i ? -3 : 3)}" y="${middle}" text-anchor="${i ? 'end' : 'start'}" fill="${color}" font-size="11" font-weight="bold" stroke="white" stroke-width="3" paint-order="stroke">${id}</text>
</g>`
  })
  const horizontal = ['G6','G7'].map((id,i)=>{
    const color = i ? '#b53521' : '#00796b'
    const y = heights[i]
    return `<g id="${id}" transform="translate(${travel/2} ${y})">
<line x1="${left}" x2="${left+spacing}" y1="0" y2="0" stroke="${color}" stroke-width=".8"/>
<text x="${left+spacing*(i ? .65 : .35)}" y="0" dominant-baseline="central" text-anchor="middle" fill="${color}" font-size="11" font-weight="bold" stroke="white" stroke-width="3" paint-order="stroke">${id}</text>
</g>`
  })
  return `<defs><clipPath id="g2-clip"><path d="${informationPath(info,project,metresPerMm)}"/></clipPath></defs>
<g id="vertical-guides" clip-path="url(#g2-clip)" data-travel="${travel}" data-metres-per-mm="${metresPerMm}">
${guides.join('\n')}
</g>
<g id="horizontal-guides" clip-path="url(#g2-clip)" data-radius="${radius}" data-right="${corner?.x===info.right}" data-top="${corner?.y===info.top}">
${horizontal.join('\n')}
</g>`
}

function informationPath(rect, project, metresPerMm) {
  const {left,right,top,bottom,roundedCorner: corner} = rect
  const [x0,y0] = project([left,top])
  const [x1,y1] = project([right,bottom])
  if (!corner) return `M${x0} ${y0} H${x1} V${y1} H${x0} Z`

  // Approach the selected corner horizontally and leave it vertically.
  const [x,y] = project([corner.x,corner.y])
  const ox = corner.x === right ? x0 : x1
  const oy = corner.y === top ? y1 : y0
  const dx = Math.sign(ox-x), dy = Math.sign(oy-y)
  const r = round(Math.min(corner.radius/metresPerMm, x1-x0, y1-y0))
  const sweep = dx === dy ? 0 : 1
  return `M${ox} ${y} H${round(x+dx*r)} A${r} ${r} 0 0 ${sweep} ${x} ${round(y+dy*r)} V${oy} H${ox} Z`
}

function insideInformation(x,y,rect) {
  if (!rect || x < rect.left || x > rect.right || y < rect.bottom || y > rect.top) return false
  const c = rect.roundedCorner
  if (!c) return true
  const r = Math.min(c.radius, rect.right-rect.left, rect.top-rect.bottom)
  // Only the quarter-circle at the designated corner cuts into the rectangle.
  const dx = Math.max(0, r-Math.abs(x-c.x))
  const dy = Math.max(0, r-Math.abs(y-c.y))
  return dx*dx + dy*dy <= r*r
}

export function get_course_map(mapPath, mapMetadataPath, coursePath, courseMetadataPath, {preview=false,mapLayoutColor='#dd5400'} = {}) {
  if (typeof mapLayoutColor !== 'string' || !/^#[0-9a-f]{6}$/i.test(mapLayoutColor))
    throw Error('Expected mapLayoutColor in #RRGGBB format')
  const map = JSON.parse(readFileSync(mapMetadataPath, 'utf8'))
  const course = JSON.parse(readFileSync(courseMetadataPath, 'utf8'))
  if (typeof map.map_id !== 'string' || !map.map_id.trim() || map.map_id !== course.map_id)
    throw Error('Map and course require matching map_id values')
  if (!Number.isSafeInteger(course.course_seed)) throw Error('Invalid course_seed')
  const boulders = readPoints(mapPath)
  const route = readPoints(coursePath)
  if (route.length < 2) throw Error('Expected at least two course points')
  const scale = 10000
  const metresPerMm = scale / 1000
  const inset = 75 / metresPerMm
  const frameWidth = 25 / metresPerMm
  // SVG centres the stroke on its path. Keep its inner edge exactly on G3.
  const frameInset = inset - frameWidth/2
  const [width,height] = course.isPortraitOrientation ? [297,420] : [420,297]
  const project = ([x,y]) => [
    round(width/2 + x/metresPerMm), round(height/2 - y/metresPerMm)
  ]
  const points = route.map(project)
  const info = course.selectedMapInformationRectangle
  const layout = informationLayout(info,project,metresPerMm)
  const title = layout ? drawTitle(layout,map.generation?.seed) : ''
  const guides = preview && layout ? adjustableGuides(info,project,metresPerMm,layout) : ''
  const overlay = info
    ? `<path id="map-information" d="${informationPath(info,project,metresPerMm)}" fill="none" stroke="#b26200" stroke-width=".7"/>`
    : ''
  // Keep coordinates relative to the A3 sheet while expanding the preview symmetrically.
  let extent = Math.max(width,height)/2
  const visible = [], excluded = []
  for (const [x,y] of boulders) {
    extent = Math.max(extent, Math.abs(x)/metresPerMm, Math.abs(y)/metresPerMm)
    const insideG3 = Math.abs(x) <= (width/2-inset)*metresPerMm &&
                     Math.abs(y) <= (height/2-inset)*metresPerMm
    const group = insideG3 && !insideInformation(x,y,info) ? visible : excluded
    group.push([x,y])
  }
  const half = Math.ceil(extent) + 5
  const size = 2*half
  const left = width/2-half, top = height/2-half
  const metaData = {
    format_version: 1, map_id: map.map_id, course_seed: course.course_seed,
    page_mm: {width,height}, scale_denominator: scale,
    center_m: [0,0], center_mm: [width/2,height/2],
    axes: 'east right, north up, page origin top left',
    boulder_radius_mm: 0.39, course_points_mm: points,
    preview_mm: {left,top,width:size,height:size},
    map_layout_color: mapLayoutColor,
    frame_mm: {innerInset:inset, width:frameWidth, outerCornerRadius:frameWidth},
    layers: ['boulders','frame',...(preview ? ['excluded-boulders'] : []),...(info ? ['map-information'] : []),'a3',...(preview ? ['a3-inset'] : []),'course',...(guides ? ['vertical-guides','horizontal-guides'] : []),...(layout ? ['ruler'] : []),...(title ? ['map-title'] : [])]
  }
  const visibleMm = visible.map(project)
  const dots = group => group.map(([x,y]) =>
    `<circle cx="${x}" cy="${y}" r="${metaData.boulder_radius_mm}"/>`).join('\n')
  const symbols = points.map(([x,y],i) => {
    const end = i === points.length-1
    const radius = end ? 3.6 : controlRadius
    let symbol = `<circle r="${radius}"/>`
    if (end) symbol += '<circle r="2.5"/>'
    if (!i) {
      const angle = Math.atan2(points[1][1]-y,points[1][0]-x)*180/Math.PI
      symbol = `<path transform="rotate(${angle})" d="M3.6 0 L-1.8 3.118 V-3.118 Z"/>`
    }
    const label = i && !end ? controlLabel(route,i,points,visibleMm,metaData.boulder_radius_mm,metresPerMm) : ''
    return `<g transform="translate(${x} ${y})">${symbol}${label}</g>`
  })
  const legs = points.slice(1).map(([x,y],i) => {
    const [a,b] = points[i]
    const length = Math.hypot(x-a,y-b)
    const start = i ? controlRadius : 3.6
    const end = i === points.length-2 ? 3.6 : controlRadius
    if (length <= start+end) return ''
    const dx = (x-a)/length, dy = (y-b)/length
    return `<path d="M${round(a+start*dx)} ${round(b+start*dy)} L${round(x-end*dx)} ${round(y-end*dy)}"/>`
  })
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}mm" height="${size}mm" viewBox="${left} ${top} ${size} ${size}" font-family="Arial,sans-serif" color="${mapLayoutColor}">
<rect x="${left}" y="${top}" width="${size}" height="${size}" fill="white"/>
<g id="boulders" fill="#171c1b">${dots(visibleMm)}</g>
<rect id="frame" x="${frameInset}" y="${frameInset}" width="${width-2*frameInset}" height="${height-2*frameInset}" fill="none" stroke="currentColor" stroke-width="${frameWidth}" stroke-linejoin="round"/>
${preview ? `<g id="excluded-boulders" fill="#e02020">${dots(excluded.map(project))}</g>` : ''}
${overlay}
<rect id="a3" width="${width}" height="${height}" fill="none" stroke="#007b96" stroke-width=".8"/>
${preview ? `<rect id="a3-inset" x="${inset}" y="${inset}" width="${width-2*inset}" height="${height-2*inset}" fill="none" stroke="#276c42" stroke-width=".7"/>` : ''}
<g id="course" fill="none" stroke="#ad126b" stroke-width=".55">${legs.join('')}${symbols.join('')}</g>
${guides}
${preview ? guideLabels(info,project,width,height,inset) : ''}
${layout ? drawRuler(layout) : ''}
${title}
</svg>`
  return {svg, metaData}
}
