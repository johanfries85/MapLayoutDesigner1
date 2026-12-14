const styles = {
  forest: 'fill="#b9d6b3"',
  water: 'fill="#93cfe0" stroke="#549fb5" stroke-width=".35"',
  road: 'fill="none" stroke="#b59574" stroke-width="1.6"',
  trail: 'fill="none" stroke="#566456" stroke-width=".45" stroke-dasharray="2 1"'
}
const round = n => Number(n.toFixed(3))
const escapeXml = s => s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')

function checkPoint(p) {
  if (!Array.isArray(p) || p.length < 2 || !p.slice(0,2).every(Number.isFinite)
      || Math.abs(p[0]) > 180 || Math.abs(p[1]) >= 90)
    throw Error('Expected [longitude, latitude] in degrees away from the poles')
  return p
}

export function render(map, course) {
  if (map?.type !== 'FeatureCollection' || !Array.isArray(map.features))
    throw Error('Expected a map FeatureCollection')
  const route = course?.geometry?.coordinates
  if (course?.type !== 'Feature' || course.geometry?.type !== 'LineString'
      || !Array.isArray(route) || route.length < 2)
    throw Error('Expected a course LineString Feature with at least two points')
  const title = String(course.properties?.name || 'Course').replace(/[\x00-\x1f]/g,' ')
  const min = [Infinity, Infinity], max = [-Infinity, -Infinity]
  for (const point of route) {
    checkPoint(point)
    for (const i of [0,1]) {
      min[i] = Math.min(min[i], point[i])
      max[i] = Math.max(max[i], point[i])
    }
  }
  const center = min.map((v,i) => (v + max[i])/2)
  const meters = [111195 * Math.cos(center[1]*Math.PI/180), 111195]
  const spans = meters.map((v,i) => v*(max[i]-min[i]))
  if (!Math.max(...spans) || max[0]-min[0] > 180) throw Error('Invalid course extent')

  // Fit the route with 12 mm of space for markers on each side.
  const frame = { x: 12, y: 35, width: 186, height: 236 }
  const scale = Math.ceil(1000*Math.max(spans[0]/162, spans[1]/212))
  const factor = [meters[0]*1000/scale, -meters[1]*1000/scale]
  const origin = [105,153]
  const project = p => factor.map((v,i) => round(origin[i]+v*(checkPoint(p)[i]-center[i])))
  const points = route.map(project)
  const layers = Object.fromEntries(Object.keys(styles).map(k => [k,[]]))
  for (const feature of map.features) {
    const kind = feature?.properties?.kind
    if (!Object.hasOwn(styles,kind)) throw Error('Unknown map kind ' + kind)
    const area = ['forest','water'].includes(kind)
    const geometry = feature.geometry
    if (geometry?.type !== (area ? 'Polygon' : 'LineString')) throw Error('Wrong geometry for ' + kind)
    const rings = area ? geometry.coordinates : [geometry.coordinates]
    if (!Array.isArray(rings) || !rings.length) throw Error('Empty geometry')
    const path = rings.map(line => {
      if (!Array.isArray(line) || line.length < (area ? 4 : 2)) throw Error('Incomplete geometry')
      return 'M'+line.map(project).join(' L')+(area ? ' Z' : '')
    }).join(' ')
    layers[kind].push('<path d="'+path+'"/>')
  }
  const layout = {
    version: 1, title, page: {width:210,height:297,unit:'mm'}, frame,
    scaleDenominator: scale, projection: {type:'local equirectangular',center,origin,factor},
    layers: [...Object.keys(styles),'course'], points
  }
  const base = Object.entries(layers).map(([k,paths]) =>
    '<g id="'+k+'" '+styles[k]+'>'+paths.join('')+'</g>').join('\n')
  const markers = points.map(([x,y],i) => {
    const last = i === points.length-1
    const loop = points[0].join() === points.at(-1).join()
    if (loop && !i) return ''
    const label = last ? (loop ? 'S/F' : 'F') : i || 'S'
    return '<g transform="translate('+x+' '+y+')">'+
      (last ? '<circle r="5" fill="none" stroke="#a01b68" stroke-width=".7"/>' : '')+
      '<circle r="3.6" fill="#a01b68" stroke="white" stroke-width=".5"/>'+
      '<text y="1.1" fill="white" text-anchor="middle" font-size="3.2">'+label+'</text></g>'
  }).join('')
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="210mm" height="297mm" viewBox="0 0 210 297" font-family="Arial,sans-serif" fill="#183f38">
<title>${escapeXml(title)}</title>
<rect width="210" height="297" fill="#fffdf7"/>
<text x="12" y="13" font-size="3.5" letter-spacing="1">COURSE MAP</text>
<text x="12" y="28" font-size="10" font-weight="bold" ${title.length>24?'textLength="150" lengthAdjust="spacingAndGlyphs"':''}>${escapeXml(title)}</text>
<path d="M190 13l-4 10 4-2 4 2Z"/><text x="190" y="29" text-anchor="middle" font-size="4">N</text>
<clipPath id="frame"><rect x="12" y="35" width="186" height="236"/></clipPath>
<g clip-path="url(#frame)" fill-rule="evenodd" stroke-linejoin="round">
<rect width="210" height="297" fill="#f3edda"/>
${base}
<g id="course">
<polyline points="${points.join(' ')}" fill="none" stroke="white" stroke-width="1.8"/>
<polyline points="${points.join(' ')}" fill="none" stroke="#a01b68" stroke-width=".95"/>
${markers}
</g></g>
<text x="12" y="284" font-size="4">1 : ${scale}</text>
<text x="198" y="284" text-anchor="end" font-size="4">S  Start    /    F  Finish</text>
</svg>`
  return {svg,layout}
}

