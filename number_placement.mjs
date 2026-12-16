import opentype from 'opentype.js'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const arial = join(process.env.WINDIR || 'C:/Windows','Fonts','arial.ttf')
const font = opentype.loadSync(existsSync(arial) ? arial :
  fileURLToPath(import.meta.resolve('@fontsource/arimo/files/arimo-latin-400-normal.woff')))
const cache = new Map()

export function textRightEdge(text,size) {
  return font.getPath(text,0,0,size).getBoundingBox().x2
}

export function textWidth(text,size) {
  return font.getAdvanceWidth(text,size)
}

// Use the same polygon edges for SVG and distance calculations. Coordinates
// are integer thousandths of a millimetre (one centimetre on the ground).
export function numberShape(number, size) {
  const key = number + ':' + size
  if (cache.has(key)) return cache.get(key)
  const text = String(number)
  const x = -font.getAdvanceWidth(text,size)/2
  const y = font.tables.os2.sxHeight * size / (2*font.unitsPerEm)
  const edges = []
  let path = '', start, last, extent = 0
  function vertex(x,y,move=false) {
    const p = [Math.round(x*1000),Math.round(y*1000)]
    extent = Math.max(extent, Math.hypot(...p))
    if (move) start = p
    else {
      if (last[0] === p[0] && last[1] === p[1]) return
      edges.push([...last,...p])
    }
    path += (move ? 'M' : 'L') + p[0]/1000 + ' ' + p[1]/1000
    last = p
  }
  for (const c of font.getPath(text,x,y,size).commands) {
    if (c.type === 'Z') {
      vertex(start[0]/1000,start[1]/1000)
      path += 'Z'
    } else if (c.type === 'Q') {
      const [a,b] = last.map(v=>v/1000)
      // Subdivide quadratic curves to within 0.002 mm of the original.
      const steps = Math.max(1,Math.ceil(Math.sqrt(Math.hypot(a-2*c.x1+c.x,b-2*c.y1+c.y)/0.008)))
      for (let i=1;i<=steps;i++) {
        const t=i/steps, u=1-t
        vertex(u*u*a+2*u*t*c.x1+t*t*c.x,u*u*b+2*u*t*c.y1+t*t*c.y)
      }
    } else if (c.type === 'M' || c.type === 'L') vertex(c.x,c.y,c.type==='M')
    else throw Error('Unsupported number outline')
  }
  const shape = {path,edges,extent}
  cache.set(key,shape)
  return shape
}

function distance(edges,x,y) {
  let inside = false, best = Infinity
  for (const [a,b,c,d] of edges) {
    const dx=c-a, dy=d-b
    if ((b>y)!==(d>y) && x<a+(y-b)*dx/dy) inside = !inside
    const t = Math.max(0,Math.min(1,((x-a)*dx+(y-b)*dy)/(dx*dx+dy*dy)))
    best = Math.min(best,(x-a-t*dx)**2+(y-b-t*dy)**2)
  }
  return inside ? 0 : Math.sqrt(best)
}

export function placeNumber(shape, initial, boulders, boulderRadius, metresPerMm) {
  const units = 1000/metresPerMm
  const maxMove = 50*units
  const clearance = 20*units + 1000*boulderRadius
  const [x,y] = initial.map(v=>Math.round(v*1000))
  const obstacles = []
  for (const [bx,by] of boulders) {
    const a = Math.round(bx*1000)-x, b = Math.round(by*1000)-y
    if (Math.hypot(a,b) <= shape.extent + clearance + maxMove)
      obstacles.push([a,b,clearance])
  }
  if (!obstacles.some(([a,b,r])=>distance(shape.edges,a,b)<r)) return initial
  obstacles.push([-x,-y,30*units])

  let result = initial, best = maxMove**2
  // Branch and bound over the SVG coordinate grid. Distance to the ink
  // can change by at most the translation, so whole boxes can be ruled out.
  function search(left,right,top,bottom) {
    const a = Math.max(left,0,-right), b = Math.max(top,0,-bottom)
    if (a*a+b*b >= best) return
    const u = Math.floor((left+right)/2), v = Math.floor((top+bottom)/2)
    const reach = Math.hypot(right-u,bottom-v)
    let valid = true
    for (const [cx,cy,r] of obstacles) {
      const gap = distance(shape.edges,cx-u,cy-v)-r
      if (gap < -reach) return
      if (gap < 0) valid = false
    }
    if (valid && u*u+v*v < best) {
      best = u*u+v*v
      result = [(x+u)/1000,(y+v)/1000]
    }
    if (!reach) return
    const xs = u<0 ? [[u+1,right],[left,u]] : [[left,u],[u+1,right]]
    const ys = v<0 ? [[v+1,bottom],[top,v]] : [[top,v],[v+1,bottom]]
    for (const [l,r] of xs) for (const [t,b] of ys)
      if (l<=r && t<=b) search(l,r,t,b)
  }
  const limit = Math.ceil(maxMove)-1
  search(-limit,limit,-limit,limit)
  return result
}
