import { evaluate_layout_configurations, configurationBoxes, select_layout_configuration,
  defaultCourseLayoutMargin, courseRemovalArea, polygonClearance } from './evaluate_layout_configurations.mjs'
import { parametersForTitle } from './layout_configuration_parameters.mjs'
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { titleOutline } from './title_outline.mjs'
import { numberShape, placeNumber, textRightEdge, textWidth } from './number_placement.mjs'
import { bottomCornerLayout, courseInfoTop, fitTitle, fitsAboveTitle, placeDetails } from './logo_layout.mjs'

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
const courseColor = '#A626FF'
const boulderColor = '#171c1b'
const layoutName = 'MapLayoutDesigner1'
function readLayoutRevision() {
  if (!existsSync(join(import.meta.dirname,'.git'))) return null
  try {
    return execFileSync('git',['rev-parse','--verify','HEAD'],
      {cwd:import.meta.dirname,encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim()
  } catch {
    return null
  }
}
const layoutRevision = readLayoutRevision()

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
  const offset = 108/metresPerMm
  const shape = numberShape(i,85.725/metresPerMm)
  const initial = [round(dx*offset),round(-dy*offset)]
  const relative = visibleMm.map(([a,b])=>[a-points[i][0],b-points[i][1]])
  const [u,v] = placeNumber(shape,initial,relative,boulderRadius,metresPerMm)
  return `<path aria-label="${i}" transform="translate(${u} ${v})" fill="${courseColor}" fill-rule="evenodd" stroke="none" d="${shape.path}"/>`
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

// Only paper-aligned sides move. The reservation still controls G2 and boulder exclusion.
function layoutArea(reserved,halfWidth,halfHeight,margin) {
  if (!reserved) return null
  const area = {
    left: reserved.left === -halfWidth ? -halfWidth+margin : reserved.left,
    right: reserved.right === halfWidth ? halfWidth-margin : reserved.right,
    top: reserved.top === halfHeight ? halfHeight-margin : reserved.top,
    bottom: reserved.bottom === -halfHeight ? -halfHeight+margin : reserved.bottom
  }
  if (area.left >= area.right || area.bottom >= area.top) return null
  const corner = reserved.roundedCorner
  if (corner) {
    area.roundedCorner = {
      x: corner.x === reserved.left ? area.left : area.right,
      y: corner.y === reserved.top ? area.top : area.bottom,
      radius: Math.min(corner.radius,area.right-area.left,area.top-area.bottom)
    }
  }
  return area
}

function informationLayout(info,project,metresPerMm) {
  if (!info) return null
  const [left,top] = project([info.left,info.top])
  const [right,bottom] = project([info.right,info.bottom])
  const spacing = 1000/metresPerMm
  const layoutWidth = info.right - info.left
  const aspectRatio = layoutWidth/(info.top-info.bottom)
  const outerMetres = Math.max(0, Math.min(130, (layoutWidth - 1000) / 2))
  const outer = outerMetres/metresPerMm
  const g8 = left+outer, g9 = right-outer
  const corner = info.roundedCorner
  const radius = corner ? round(Math.min(corner.radius/metresPerMm,right-left,bottom-top)) : 0
  const cut = radius-Math.sqrt(Math.max(0,radius**2-Math.max(0,radius-outer)**2))
  const start = top + (corner?.y===info.top ? cut : 0)
  const end = bottom - (corner?.y===info.bottom ? cut : 0)
  const heights = [1,2].map(n=>round(start+(end-start)*n/3))
  return {aspectRatio,left,right,top,bottom,spacing,outerMetres,g8,g9,corner,radius,heights,start,end}
}

function measureTitle({g8,g9},seed,metresPerMm) {
  const outline = titleOutline(seed)
  if (!outline) return null
  const maxWidth = 1250/metresPerMm
  const scale = Math.min(maxWidth,g9-g8)/(outline.x2-outline.x1)
  return {...outline,maxWidth,scale}
}

function drawTitle({contentX:x,heights},metrics,alignTop,alignRight) {
  const {title,path,x1,x2,y2,inkHeight,maxWidth,scale} = metrics
  // Anchor the visible ink, including the overshoot below the font baseline.
  return `<g id="map-title" fill="currentColor" data-max-width="${maxWidth}" data-ink-height="${inkHeight}" data-align-right="${alignRight}" data-align-top="${alignTop}" data-ink-width="${x2-x1}" transform="translate(${x} ${heights[0]}) scale(${scale})">
<title>${title}</title>
<path transform="translate(${-x1} ${-y2})" d="${path.toPathData(5)}"/>
</g>`
}

const barTop = 6.5
const barHeight = 1.9
const rulerStroke = 0.32
const barBottom = round(barTop-barHeight)

const northArrowPaths = `<path d="M78 20 145 100H94V285H66V100H11Z"/>
<path d="M11 109 121 203V111H147V257L38 166V255H11Z"/>`

function drawNorthArrow({edgeX,useRightEdge,heights,start,aspectRatio,contentX,cornerLayout,baselineGap},metrics,metresPerMm,shift=0) {
  // Leg 13's visible bounds are x=11..147, y=20..285. The N starts at y=109.
  const symbolHeight = 285-20
  const barOffset = -barBottom+rulerStroke/2
  const nOffset = 210/metresPerMm+barOffset
  const sideArrow = cornerLayout?.sideArrow
  const scale = sideArrow ? (heights[0]-heights[1]+barTop+rulerStroke/2)/symbolHeight : (baselineGap+barOffset+metrics.bHeight*metrics.scale)/symbolHeight
  const titleTop = heights[0]-metrics.inkHeight*metrics.scale
  const gap = 130/metresPerMm
  const above = !cornerLayout && fitsAboveTitle(start,aspectRatio,titleTop,symbolHeight*scale,gap)
  const anchor = !sideArrow && !above && useRightEdge ? 147 : 11
  const x = cornerLayout?.split ? edgeX-gap-136*scale : sideArrow ? edgeX+gap : above ? contentX : edgeX+shift
  const y = sideArrow ? heights[0]-(285-109)*scale : cornerLayout || above ? (cornerLayout?.arrowBottom ?? titleTop-gap)-(285-109)*scale : heights[1]+nOffset
  const box = {left:x+(11-anchor)*scale,right:x+(147-anchor)*scale,
    bottom:y+(285-109)*scale}
  const svg = `<g id="north-arrow" fill="currentColor" role="img" aria-label="North arrow"
 data-side-arrow="${Boolean(sideArrow)}" data-n-offset="${nOffset}" data-bar-offset="${barOffset}" data-bottom-corner="${Boolean(cornerLayout)}"
 data-b-height="${metrics.bHeight}" data-symbol-height="${symbolHeight}"
 transform="translate(${x} ${y}) scale(${scale})">
<g transform="translate(${-anchor} -109)">
${northArrowPaths}
</g></g>`
  return {svg,box}
}

function drawRuler({edgeX,useRightEdge,spacing,heights,baselineGap},centerX,id='ruler') {
  const step = spacing/10
  const segments = [], marks = []
  for (let i=0;i<=10;i++) {
    const x = i*step
    if (i<10) segments.push(`<rect x="${x}" y="-${barTop}" width="${step}" height="${barHeight}" fill="${i%2 ? 'white' : 'currentColor'}"/>`)
    marks.push(`<path d="M${x} -${barTop} V-3.1" stroke="currentColor" stroke-width="${rulerStroke}"/>`)
    if (i<=5 || i===10) {
      const label = i===10 ? '1 km' : i===5 ? '500 m' : i*100
      marks.push(`<text x="${x}" y="0">${label}</text>`)
    }
  }
  const x = useRightEdge ? edgeX-spacing : edgeX
  return `<g id="${id}" transform="translate(${x} ${heights[1]})" data-baseline-gap="${baselineGap}" data-center-x="${centerX}" data-spacing="${spacing}">
<g fill="currentColor" font-size="2.9" font-weight="bold" text-anchor="middle">
${segments.join('\n')}
<path d="M0 -${barTop} H${spacing} M0 -${barBottom} H${spacing}" stroke="currentColor" stroke-width="${rulerStroke}"/>
${marks.join('\n')}
</g></g>`
}

function segmentGuides(area,project,metresPerMm,layout) {
  const {left,right,top,bottom,outerMetres,g8,g9} = layout
  const lines = ['G8','G9'].map((id,i)=>{
    const color = i ? '#7941a5' : '#006e87'
    const x = i ? g9 : g8
    return `<g id="${id}" transform="translate(${x} 0)">
<line x1="0" x2="0" y1="${top}" y2="${bottom}" stroke="${color}" stroke-width=".8" stroke-dasharray="3 1.5"/>
<text x="${i ? -3 : 3}" y="${top+(bottom-top)*.75}" text-anchor="${i ? 'end' : 'start'}" fill="${color}" font-size="11" font-weight="bold" stroke="white" stroke-width="3" paint-order="stroke">${id}</text>
</g>`
  })
  return `<defs><clipPath id="layout-clip"><path d="${informationPath(area,project,metresPerMm)}"/></clipPath></defs>
<g id="segment-guides" clip-path="url(#layout-clip)" data-left="${left}" data-right="${right}" data-aspect-ratio="${layout.aspectRatio}" data-metres-per-mm="${metresPerMm}" data-default-width="${outerMetres}" data-radius="${layout.radius}" data-top="${layout.corner?.y===area.top}">
${lines.join('\n')}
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

function readLogo(path) {
  const png = readFileSync(path)
  if (png.length < 33 || png.toString('hex',0,8) !== '89504e470d0a1a0a' ||
      png.toString('ascii',12,16) !== 'IHDR' || !png.readUInt32BE(16) || !png.readUInt32BE(20))
    throw Error('Expected a PNG logo')
  // The supplied Lost & Found artwork has 184 pixels before the L.
  const inset = png.readUInt32BE(16)===2172 && png.readUInt32BE(20)===724 ? 184/2172 : 0
  return {inset,ratio:png.readUInt32BE(16)/png.readUInt32BE(20),data:png.toString('base64')}
}

function generationCredit(label,generation,seed) {
  const {generator,git_commit_hash:hash} = generation ?? {}
  if (!generator || !Number.isSafeInteger(seed) || !/^[a-f0-9]{7,}$/i.test(hash)) return ''
  return `${label} generated by ${generator}, seed ${seed} (rev. ${hash.slice(0,7)}).`
}

function drawCourseInfo(name,length,x,y,leftAligned=false) {
  const size = 13*25.4/72
  const label = `Course length: ${Math.round(length)} m`
  const width = Math.max(textWidth(name,size),textWidth(label,size))
  const safe = name.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
  const heading = name ? `<text id="course-name" y="4">${safe}</text>` : ''
  return `<g id="course-info" fill="${courseColor}" font-size="${size}" text-anchor="start" transform="translate(${x} ${y})">
<g transform="translate(${leftAligned ? 0 : -width/2} 0)">
${heading}
<text id="course-length" y="${name ? 10 : 4}">${label}</text>
</g></g>`
}

function previewDetails(layout,metrics,ruler,arrow,png,creditWidth,lines) {
  const {g8,g9,start,end,contentX,heights,edgeX,useRightEdge,spacing} = layout
  const titleWidth = metrics ? Math.min(metrics.maxWidth,g9-g8) : 0
  const rulerX = useRightEdge ? edgeX-spacing : edgeX
  const stack = metrics || ruler ? {
    left:ruler ? Math.min(contentX,rulerX) : contentX,
    right:Math.max(contentX+titleWidth,ruler ? rulerX+spacing : contentX),
    baseline:ruler ? heights[1] : heights[0]
  } : null
  return placeDetails(png?.ratio,creditWidth,lines.length,
    {aspectRatio:layout.aspectRatio,left:g8,right:g9,top:start+5,bottom:end-2,bottomCorner:layout.cornerLayout,atTop:layout.atTop,frameLeft:layout.left,frameRight:layout.right,centerX:layout.centerX,logoInset:png?.inset},stack,arrow)
}

function drawDetails(png,generation,course,layout,metrics,ruler,arrow) {
  if (!layout) return {}
  const lines = [
    {id:'map-credit',text:generationCredit('Map',generation,generation?.seed)},
    {id:'course-credit',text:generationCredit('Course',course.generation ?? course,course.course_seed)},
    {id:'layout-credit',text:layoutRevision
      ? `Layout generated by ${layoutName} (rev. ${layoutRevision.slice(0,7)}).` : ''}
  ].filter(line=>line.text)
  const creditSize = 6*25.4/72 // points to page millimetres
  const creditWidth = Math.max(0,...lines.map(line=>textRightEdge(line.text,creditSize)))
  const positions = layout.boxes ? {
    logo:png ? layout.boxes.logo : null,
    credit:lines.length ? {...layout.boxes.credits,scale:1} : null,
    info:layout.boxes.info,mode:layout.mode
  } : previewDetails(layout,metrics,ruler,arrow,png,creditWidth,lines)
  const {logo:box,credit,info,mode,arrowShift} = positions
  const {x,y,width,height} = box ?? {x:0,y:0,width:0,height:0}
  const image = png ? `<image id="logo" aria-label="Logo" data-ratio="${png.ratio}" data-inset="${png.inset}" x="${x}" y="${y}" width="${width}" height="${height}" href="data:image/png;base64,${png.data}"/>` : ''
  const transform = credit ? `translate(${credit.x} ${credit.y}) scale(${credit.scale})` : 'scale(0)'
  const rows = lines.map(({id,text},i)=>{
    const safe = text.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
    return `<text id="${id}" fill="#666666" y="${4+3*i}">${safe}</text>`
  }).join('')
  const text = rows ? `<g id="credits" font-size="${creditSize}" data-width="${creditWidth}" transform="${transform}">${rows}</g>` : ''
  const explanation = `<g id="game-info" transform="${info ? `translate(${info.x} ${info.y})` : 'scale(0)'}">
<text fill="black" font-size="${8*25.4/72}">
<tspan x="0" y="2.5">This map is designed for the orienteering game</tspan>
<tspan x="0" dy="3.7">Lost &amp; Found. It depicts a perfectly flat forest</tspan>
<tspan x="0" dy="3.7">(white) with boulders (black dots). For more</tspan>
<tspan x="0" dy="3.7">information, visit www.lostandfound.???.</tspan>
</text></g>`
  return {box,credit,info,mode,arrowShift,layers:credit ? lines.map(line=>line.id) : [],svg:explanation+image+text}
}

// Ground metres. The design tools may override these for experiments.
export const layoutDefaults = Object.freeze({marginMetres:42,courseLayoutMargin:defaultCourseLayoutMargin})
const defaultColor = '#dd5400'

export function get_course_map(mapPath, mapMetadataPath, coursePath, courseMetadataPath, logoPath, courseName = '', mapLayoutColor = defaultColor, courseLayoutMargin = defaultCourseLayoutMargin) {
  if (!Number.isFinite(courseLayoutMargin) || courseLayoutMargin < 0) throw new RangeError('Invalid courseLayoutMargin')
  return renderCourseMap(mapPath,mapMetadataPath,coursePath,courseMetadataPath,logoPath,courseName,
    mapLayoutColor,false,layoutDefaults.marginMetres,courseLayoutMargin)
}

export function previewCourseMap(mapPath, mapMetadataPath, coursePath, courseMetadataPath, logoPath, courseName = '', marginMetres = layoutDefaults.marginMetres) {
  return renderCourseMap(mapPath,mapMetadataPath,coursePath,courseMetadataPath,logoPath,courseName,
    defaultColor,true,marginMetres)
}

function renderCourseMap(mapPath,mapMetadataPath,coursePath,courseMetadataPath,logoPath,courseName,mapLayoutColor,preview,marginMetres,courseLayoutMargin) {
  if (logoPath && typeof logoPath === 'object' && !(logoPath instanceof URL)) throw Error('Expected a logo path')
  if (typeof courseName !== 'string') throw Error('Expected courseName to be a string')
  if (!Number.isFinite(marginMetres) || marginMetres < 25 || marginMetres >= 1485)
    throw Error('The margin must fit the 25 m frame and leave space inside G3.')
  if (typeof mapLayoutColor !== 'string' || !/^#[0-9a-f]{6}$/i.test(mapLayoutColor))
    throw Error('Expected mapLayoutColor in #RRGGBB format')
  const map = JSON.parse(readFileSync(mapMetadataPath, 'utf8'))
  const course = JSON.parse(readFileSync(courseMetadataPath, 'utf8'))
  if (typeof map.map_id !== 'string' || !map.map_id.trim() || map.map_id !== course.map_id)
    throw Error('Map and course require matching map_id values')
  if (!Number.isSafeInteger(course.course_seed)) throw Error('Invalid course_seed')
  const boulders = readPoints(mapPath)
  const route = readPoints(coursePath)
  // Measure the final course before projection or shortening the drawn legs.
  let courseLength = 0
  for (let i=1;i<route.length;i++) {
    courseLength += Math.hypot(route[i][0]-route[i-1][0],route[i][1]-route[i-1][1])
  }
  if (route.length < 2) throw Error('Expected at least two course points')
  const scale = 10000
  const metresPerMm = scale / 1000
  const inset = marginMetres / metresPerMm
  const frameWidth = 25 / metresPerMm
  // SVG centres the stroke on its path. Keep its inner edge exactly on G3.
  const frameInset = inset - frameWidth/2
  const [width,height] = course.isPortraitOrientation ? [297,420] : [420,297]
  const project = ([x,y]) => [
    round(width/2 + x/metresPerMm), round(height/2 - y/metresPerMm)
  ]
  const points = route.map(project)
  const outline = !preview && titleOutline(map.generation?.seed)
  const {info,area,layout,ruler,northArrow,details,courseInfo,title,selection,boxes} = outline
    ? selectedArtwork(route,outline,width,height,inset,map,course,logoPath,courseName,courseLength,courseLayoutMargin)
    : previewArtwork(course,map,width,height,metresPerMm,marginMetres,project,inset,logoPath,courseName,courseLength)
  const segments = preview && area ? segmentGuides(area,project,metresPerMm,layout) : ''
  const overlay = info
    ? `<path id="map-information" d="${informationPath(info,project,metresPerMm)}" fill="none" stroke="#b26200" stroke-width=".7"/>`
    : ''
  // Keep coordinates relative to the A3 sheet while expanding the preview symmetrically.
  let extent = Math.max(width,height)/2
  const visible = [], excluded = []
  const halfG3Width = width/2*metresPerMm-marginMetres
  const halfG3Height = height/2*metresPerMm-marginMetres
  const [corner,mode] = selection?.configuration.split('-') ?? []
  const aspect = selection && (outline.x2-outline.x1)/outline.inkHeight
  const removal = selection && courseRemovalArea(corner,mode,selection.goodnessNumber,
    aspect,parametersForTitle(outline.title,aspect))
  for (const [x,y] of boulders) {
    extent = Math.max(extent, Math.abs(x)/metresPerMm, Math.abs(y)/metresPerMm)
    const insideG3 = Math.abs(x) <= halfG3Width && Math.abs(y) <= halfG3Height
    const covered = removal ? polygonClearance([[
      halfG3Width+(corner[1]==='L' ? x : -x),
      halfG3Height+(corner[0]==='T' ? -y : y)
    ]],removal.polygon) <= removal.radius : insideInformation(x,y,info)
    const group = insideG3 && !covered ? visible : excluded
    group.push([x,y])
  }
  const half = Math.ceil(extent) + 5
  const canvasWidth = preview ? 2*half : width
  const canvasHeight = preview ? 2*half : height
  const left = (width-canvasWidth)/2, top = (height-canvasHeight)/2
  const metaData = {
    format_version: 1, map_id: map.map_id, course_seed: course.course_seed,
    course_name: courseName,
    course_length_m: courseLength,
    generation: {generator:layoutName,git_commit_hash:layoutRevision},
    page_mm: {width,height}, scale_denominator: scale,
    center_m: [0,0], center_mm: [width/2,height/2],
    axes: 'east right, north up, page origin top left',
    boulder_radius_mm: 0.39, course_points_mm: points,
    preview_mm: {left,top,width:canvasWidth,height:canvasHeight},
    map_layout_color: mapLayoutColor,
    layout_area_m: area,
    ...(selection ? {layout_configuration:selection,layout_boxes_mm:boxes,course_margin_m:courseLayoutMargin} : {}),
    logo_mm: details.box ?? null,
    credits_mm: details.credit ?? null,
    information_layout: details.mode ?? null,
    game_info_mm: details.info ?? null,
    frame_mm: {innerInset:inset, width:frameWidth, outerCornerRadius:frameWidth},
    layers: ['boulders','frame',...(preview ? ['excluded-boulders'] : []),...(info ? ['map-information'] : []),...(preview ? ['a3','a3-inset'] : []),'course',
      ...(segments ? ['segment-guides'] : []),
      ...(ruler ? ['ruler'] : []),...(title ? ['map-title'] : []),...(northArrow ? ['north-arrow'] : []),
      ...(courseInfo ? ['course-info'] : []),...(details.box ? ['logo'] : []),...(details.layers ?? []),...(details.info ? ['game-info'] : [])]
  }
  const visibleMm = visible.map(project)
  const dots = group => group.map(([x,y]) =>
    `<circle cx="${x}" cy="${y}" r="${metaData.boulder_radius_mm}"/>`).join('\n')
  const startSide = 90/metresPerMm
  const tip = startSide/Math.sqrt(3)
  const controlRadius = 37.5/metresPerMm
  const finishRadius = 45/metresPerMm
  const gap = 10/metresPerMm
  const symbols = points.map(([x,y],i) => {
    const end = i === points.length-1
    let symbol = end
      ? `<circle r="${finishRadius}"/><circle r="${30/metresPerMm}"/>`
      : `<circle r="${controlRadius}"/>`
    if (!i) {
      const angle = Math.atan2(points[1][1]-y,points[1][0]-x)*180/Math.PI
      symbol = `<path transform="rotate(${angle})" d="M${tip} 0 L${-tip/2} ${startSide/2} V${-startSide/2} Z"/>`
    }
    const label = i && !end ? controlLabel(route,i,points,visibleMm,metaData.boulder_radius_mm,metresPerMm) : ''
    return `<g transform="translate(${x} ${y})">${symbol}${label}</g>`
  })
  const legs = points.slice(1).map(([x,y],i) => {
    const [a,b] = points[i]
    const length = Math.hypot(x-a,y-b)
    const start = (i ? controlRadius : tip)+gap
    const end = (i === points.length-2 ? finishRadius : controlRadius)+gap
    if (length <= start+end) return ''
    const dx = (x-a)/length, dy = (y-b)/length
    return `<path d="M${round(a+start*dx)} ${round(b+start*dy)} L${round(x-end*dx)} ${round(y-end*dy)}"/>`
  })
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${canvasWidth}mm" height="${canvasHeight}mm" viewBox="${left} ${top} ${canvasWidth} ${canvasHeight}" font-family="Arial,sans-serif" color="${mapLayoutColor}">
<rect x="${left}" y="${top}" width="${canvasWidth}" height="${canvasHeight}" fill="white"/>
<g id="boulders" fill="${boulderColor}">${dots(visibleMm)}</g>
<rect id="frame" x="${frameInset}" y="${frameInset}" width="${width-2*frameInset}" height="${height-2*frameInset}" fill="none" stroke="currentColor" stroke-width="${frameWidth}" stroke-linejoin="round"/>
${preview ? `<g id="excluded-boulders" fill="#e02020">${dots(excluded.map(project))}</g>` : ''}
${overlay}
${preview ? `<rect id="a3" width="${width}" height="${height}" fill="none" stroke="#007b96" stroke-width=".8"/>
<rect id="a3-inset" x="${inset}" y="${inset}" width="${width-2*inset}" height="${height-2*inset}" fill="none" stroke="#276c42" stroke-width=".7"/>` : ''}
<g id="course" fill="none" stroke="${courseColor}" stroke-width="${5.2/metresPerMm}">${legs.join('')}${symbols.join('')}</g>
${segments}
${preview ? guideLabels(info,project,width,height,inset) : ''}
${ruler || (preview ? `<defs>${drawRuler({edgeX:0,spacing:1000/metresPerMm,heights:[0,0],baselineGap:0},width/2,'preview-ruler')}</defs>` : '')}
${title}
${northArrow?.svg ?? (preview ? `<defs><g id="preview-arrow">${northArrowPaths}</g></defs>` : '')}
${courseInfo}
${details.svg ?? ''}
</svg>`
  return {svg, metaData}
}

function previewArtwork(course,map,width,height,metresPerMm,marginMetres,project,inset,logoPath,courseName,courseLength) {
  const info = course.selectedMapInformationRectangle
  const area = layoutArea(info,width*metresPerMm/2,height*metresPerMm/2,marginMetres)
  const layout = informationLayout(area,project,metresPerMm)
  const metrics = layout && measureTitle(layout,map.generation?.seed,metresPerMm)
  const alignTop = info?.top === height*metresPerMm/2
  const halfWidth = width*metresPerMm/2
  // Vertical strips use their top corner. Horizontal strips anchor on the left.
  const alignRight = info?.right === halfWidth && info.left > -halfWidth
  if (metrics && alignTop) {
    const bottom = inset + layout.outerMetres/metresPerMm + metrics.inkHeight*metrics.scale
    layout.heights[0] = Math.max(layout.start,Math.min(layout.end,bottom))
    layout.heights[1] = Math.max(layout.heights[0],layout.heights[1])
  }
  const png = logoPath && layout && readLogo(logoPath)
  const hasRuler = layout && area.right-area.left >= 1000
  if (layout) {
    const titleWidth = metrics ? Math.min(metrics.maxWidth,layout.g9-layout.g8) : 0
    layout.centerX = width/2
    layout.atTop = alignTop
    layout.contentX = alignRight && metrics ? layout.g9-titleWidth : layout.g8
    layout.useRightEdge = titleWidth > 0 && layout.contentX+titleWidth/2 < layout.centerX
    layout.edgeX = layout.contentX + (layout.useRightEdge ? titleWidth : 0)
    layout.baselineGap = metrics ? 130/metresPerMm + barTop + rulerStroke/2 : 0
    if (metrics && hasRuler) {
      if (!alignTop) {
        layout.heights[0] = fitTitle(layout.heights[0],layout.start,layout.end,
          metrics.inkHeight*metrics.scale,layout.baselineGap)
      }
      layout.heights[0] = Math.max(layout.start,Math.min(layout.heights[0],layout.end-layout.baselineGap))
      layout.heights[1] = layout.heights[0]+layout.baselineGap
      const heightMm = layout.end-layout.start
      const lowerLeft = area.left === -halfWidth+marginMetres
      const wideLeft = lowerLeft && layout.aspectRatio >= 2 && layout.g9-layout.g8 >= 155
      const wideRight = alignRight && heightMm < 105 && layout.aspectRatio >= 2 &&
        layout.g9-layout.g8 >= 230
      const lowerRight = alignRight
      if (!alignTop && area.bottom === -height*metresPerMm/2+marginMetres && (lowerLeft || lowerRight)) {
        layout.cornerLayout = bottomCornerLayout(layout.start,layout.bottom,layout.heights[0],
          metrics.inkHeight*metrics.scale,lowerRight,wideRight,layout.outerMetres/metresPerMm)
        layout.cornerLayout.sideArrow = wideLeft || wideRight
        layout.heights = [layout.cornerLayout.titleBottom,layout.cornerLayout.baseline]
        layout.useRightEdge = !lowerRight
        layout.edgeX = layout.contentX+(lowerRight ? 0 : titleWidth)
      }
    }
  }
  const ruler = hasRuler ? drawRuler(layout,layout.centerX) : ''
  let northArrow = hasRuler && metrics
    ? drawNorthArrow(layout,metrics,metresPerMm) : null
  const details = drawDetails(png,map.generation,course,layout,metrics,ruler,northArrow?.box)
  if (details.arrowShift) northArrow = drawNorthArrow(layout,metrics,metresPerMm,details.arrowShift)
  const courseInfo = layout ? drawCourseInfo(courseName,courseLength,(layout.g8+layout.g9)/2,
    layout.cornerLayout?.courseTop ?? courseInfoTop(layout.heights[hasRuler ? 1 : 0],northArrow?.box,details.box,
      details.credit,details.layers?.length,details.info)) : ''
  const title = metrics ? drawTitle(layout,metrics,alignTop,alignRight) : ''
  return {info,area,layout,ruler,northArrow,details,courseInfo,title}
}

function selectedArtwork(route,outline,width,height,inset,map,course,logoPath,courseName,courseLength,courseLayoutMargin) {
  const results = evaluate_layout_configurations(route,courseLayoutMargin,outline.title,!course.isPortraitOrientation,layoutDefaults.marginMetres)
  const selection = select_layout_configuration(results)
  if (!selection) throw Error('No feasible layout configuration at the required course margin of '+courseLayoutMargin+' m')
  const boxes = configurationBoxes(selection,outline,width,height,inset)
  const [corner,mode] = selection.configuration.split('-')
  const t = boxes.title, a = boxes.arrow, c = boxes.course
  const title = drawTitle({contentX:t.x,heights:[t.y+t.height]},
    {...outline,maxWidth:125,scale:t.height/outline.inkHeight},corner[0]==='T',corner[1]==='R')
  // The ruler envelope includes the zero label and the top half-stroke.
  const baseline = boxes.ruler.y+barTop+rulerStroke/2
  const ruler = drawRuler({edgeX:boxes.ruler.x+1,spacing:100,heights:[0,baseline],
    baselineGap:baseline-t.y-t.height},width/2)
  const northArrow = {svg:`<g id="north-arrow" fill="currentColor" role="img" aria-label="North arrow"
    transform="translate(${a.x} ${a.y}) scale(${a.height/265}) translate(-11 -20)">${northArrowPaths}</g>`}
  const png = logoPath && readLogo(logoPath)
  const details = drawDetails(png,map.generation,course,{boxes,mode})
  const courseInfo = drawCourseInfo(courseName,courseLength,c.x,c.y,true)
  return {selection,boxes,title,ruler,northArrow,details,courseInfo,area:null}
}
