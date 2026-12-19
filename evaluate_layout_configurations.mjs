import { largestEmptyTriangle, boulderExclusionRangeFactors } from './logo_layout.mjs'
import { measureTitleText } from './title_outline.mjs'
import { parametersForTitle, fittedRemovalArea } from './layout_configuration_parameters.mjs'

export const defaultCourseLayoutMargin = 400 // ground metres

// Ground metres. Each corner has its own coordinates increasing toward the
// opposite corner. These fixed print envelopes model the default preview,
// including three revision lines and a two-line "Course of the day" block.
// The caller supplies no logo, course name or generator/revision strings.
function components(corner, mode, h, width, named) {
  const top = corner[0] === 'T', left = corner[1] === 'L'
  const inset = 0.55*h, end = inset+width
  const barStart = inset+1.75*h
  const barEnd = barStart+22.2 // 19 m bar plus outline
  const baseHeight = barEnd-inset
  const baseWidth = baseHeight*136/265
  const factor = {H:1.15,I:1.25,V:1.3}[mode]
  const boxes = []
  function add(name,x,y,w,d) {
    if (named) named[name] = {x,y,w,d}
    boxes.push([x,y,x+w,y+d])
  }
  add('title',inset,inset,width,h)
  // Include end labels and ticks, always on the geographic south side.
  add('ruler',end-1000-(left ? 10 : 35),barStart-(top ? 0 : 55),1045,77.2)
  const infoWidth = 600, creditWidth = 700, creditHeight = 95
  const logoHeight = 500/3
  const stackHeight = logoHeight+5+140+20+creditHeight
  const blockY = barEnd+0.55*h
  const blockEnd = inset+creditWidth
  const arrowX = mode === 'V' ? blockEnd+h-(corner === 'TL' ? 25 : 0) : end+h
  const arrowY = mode === 'V' ? barEnd+1.04*h-(top ? 0 : 50) : inset
  add('arrow',arrowX,arrowY,baseWidth*factor,baseHeight*factor)
  const course = (x,y) => add('course',x,y,620,115)
  if (mode === 'H') {
    const row = blockY+(top ? 15 : 0)
    add('info',inset,row,infoWidth,140)
    add('logo',inset+infoWidth+50,row,500,logoHeight)
    const creditY = 0.6*inset
    add('credits',arrowX+baseWidth+0.4*h+(top ? 0 : 40),creditY,creditWidth,creditHeight)
    course(arrowX+baseWidth*factor+1.14*h,creditY+creditHeight+0.55*h)
  } else {
    // Preserve the logo/info/credits reading order even in bottom corners.
    function stack(name,x,y,w,d) {
      add(name,x,blockY+(top ? y : stackHeight-y-d),w,d)
    }
    const logoInset = 500*184/2172
    stack('logo',left ? inset-logoInset : blockEnd-500+logoInset,0,500,logoHeight)
    stack('info',left ? inset : blockEnd-infoWidth,logoHeight+5,infoWidth,140)
    stack('credits',inset,stackHeight-creditHeight,creditWidth,creditHeight)
    if (mode === 'V') course((top ? 1.03 : 0.92)*h,blockY+stackHeight+(top ? 0.48 : 0.37)*h)
    else course(blockEnd+0.45*h,barEnd+1.3*h)
  }
  return boxes
}

// Project the same component envelopes used for clearance checks to page mm.
export function configurationBoxes(result,outline,pageWidth,pageHeight,inset) {
  const [corner,mode] = result.configuration.split('-')
  const h = result.goodnessNumber
  const boxes = {}
  components(corner,mode,h,h*(outline.x2-outline.x1)/outline.inkHeight,boxes)
  for (const [name,{x,y,w,d}] of Object.entries(boxes)) {
    boxes[name] = {
      x:corner[1]==='L' ? inset+x/10 : pageWidth-inset-(x+w)/10,
      y:corner[0]==='T' ? inset+y/10 : pageHeight-inset-(y+d)/10,
      width:w/10,height:d/10
    }
  }
  return boxes
}

export function select_layout_configuration(results) {
  let best = null
  for (const result of results) {
    if (!result.feasible) continue
    if (!best || result.goodnessNumber > best.goodnessNumber ||
        (result.goodnessNumber === best.goodnessNumber && result.minimumDistance > best.minimumDistance)) {
      best = result
    }
  }
  return best
}

// Local axes point inward from the G3 corner. The polygon includes the
// empty spaces between components, but omits the largest clear triangle.
export function cornerPolygon(boxes) {
  const width = Math.max(...boxes.map(b=>b[2]))
  const height = Math.max(...boxes.map(b=>b[3]))
  const cut = largestEmptyTriangle(width,height,boxes.map(b=>[width-b[2],height-b[3]]))
  const vertices = [[0,0],[width,0]]
  if (cut) vertices.push([width,height-cut.b],[width-cut.a,height])
  else vertices.push([width,height])
  vertices.push([0,height])
  return vertices
}

function squaredDistance(x,y,dx,dy) {
  const length2 = dx*dx+dy*dy
  const t = length2 ? Math.min(1,Math.max(0,(x*dx+y*dy)/length2)) : 0
  return (x-t*dx)**2+(y-t*dy)**2
}

// Clip each leg against the interior of a convex polygon. A negative result
// distinguishes penetration from permitted boundary contact at zero margin.
export function polygonClearance(points,polygon) {
  let best = Infinity
  for (let j=0;j<Math.max(1,points.length-1);j++) {
    const [x,y] = points[j], [u,v] = points[j+1] ?? points[j]
    let enter = 0, exit = 1
    for (let i=0;i<polygon.length;i++) {
      const [a,b] = polygon[i], [c,d] = polygon[(i+1)%polygon.length]
      const dx = c-a, dy = d-b
      if (!dx && !dy) continue
      const start = dx*(y-b)-dy*(x-a)
      const end = dx*(v-b)-dy*(u-a)
      if (start<=0 && end<=0) exit = -1
      else if (start<=0) enter = Math.max(enter,start/(start-end))
      else if (end<=0) exit = Math.min(exit,start/(start-end))
      // For disjoint segments at least one closest point is an endpoint.
      best = Math.min(best,squaredDistance(x-a,y-b,dx,dy),
        squaredDistance(u-a,v-b,dx,dy),squaredDistance(a-x,b-y,u-x,v-y))
    }
    if (enter < exit) return -1
  }
  return Math.sqrt(best)
}

// Coordinates in metres, measured inward from the selected G3 corner.
export function boulderRemovalArea(corner,mode,h,aspect,namedBoxes) {
  const disposition = {H:'horizontal',I:'intermediate',V:'vertical'}[mode]
  return {
    polygon:cornerPolygon(components(corner,mode,h,h*aspect,namedBoxes)),
    radius:h*boulderExclusionRangeFactors[disposition]
  }
}

export function courseRemovalArea(corner,mode,h,aspect,configurations) {
  return configurations ? fittedRemovalArea(configurations[corner+'-'+mode],h)
    : boulderRemovalArea(corner,mode,h,aspect)
}

function evaluateCorner(points,margin,corner,mode,aspect,w,d,configurations) {
  const min = 1000/aspect, max = 1250/aspect
  const first = components(corner,mode,min,1000)
  const last = components(corner,mode,max,1250)
  // All four edges are affine in H. Clip the search interval to G3.
  let low = min, high = max
  for (const [i,box] of first.entries()) {
    for (const [j,limit] of [0,0,w,d].entries()) {
      const sign = j < 2 ? -1 : 1
      const a = sign*(box[j]-limit), b = sign*(last[i][j]-limit)
      if (a > 0 && b > 0) return null
      if (a > 0) low = Math.max(low,min+(max-min)*a/(a-b))
      if (b > 0) high = Math.min(high,min+(max-min)*(-a)/(b-a))
    }
  }
  if (low > high) return null

  const distance = h => {
    // The boulderRemovalArea is the polygon expanded by a disk of radius H*factor.
    // Subtracting the radius accounts for rounded corners as well as straight edges.
    const {polygon,radius} = courseRemovalArea(corner,mode,h,aspect,configurations)
    return polygonClearance(points,polygon)-radius
  }
  // Sample both sides of every jump so refinement stays on one branch.
  const steps = Math.max(1,Math.ceil((high-low)/0.02))
  const heights = Array.from({length:steps+1},(_,i)=>i===steps ? low : high-(high-low)*i/steps)
  if (configurations) {
    for (const {HLim} of Object.values(configurations[corner+'-'+mode])) {
      if (HLim>low && HLim<=high) heights.push(HLim,Math.max(low,HLim-1e-10))
    }
    heights.sort((a,b)=>b-a)
  }
  let previous = high, best = 0
  for (let h of heights) {
    let gap = distance(h)
    if (gap>=margin-1e-9) {
      while (previous-h>1e-8) {
        const mid = (previous+h)/2
        const candidate = distance(mid)
        if (candidate>=margin) {
          h = mid
          gap = candidate
        } else previous = mid
      }
      return {goodnessNumber:h,minimumDistance:Math.max(margin,gap)}
    }
    best = Math.max(best,gap)
    previous = h
  }
  return {goodnessNumber:null,minimumDistance:best}
}

/**
 * Evaluate all 12 Setup 2 configurations without breaking ties.
 * Coordinates are [east,north] in metres from the A3 centre at 1:10,000.
 * goodnessNumber is the maximum feasible printed title height H in ground
 * metres (title width 1000..1250 m), directly usable by the layout designer.
 * Exact margin contact is allowed. At zero margin, interiors may not overlap.
 * minimumDistance measures clearance to the boulder removal area at H, in metres.
 * For infeasible results report the best sampled clearance instead,
 * or null when no permitted title height fits the frame.
 */
export function evaluate_layout_configurations(pointSequence,courseLayoutMargin=defaultCourseLayoutMargin,title,isLandscape,frameMargin=42) {
  if (!Array.isArray(pointSequence) || !pointSequence.length ||
      pointSequence.some(p=>!Array.isArray(p) || p.length!==2 || !p.every(Number.isFinite)))
    throw new TypeError('Expected a nonempty sequence of finite [x,y] pairs')
  if (!Number.isFinite(courseLayoutMargin) || courseLayoutMargin < 0) throw new RangeError('Invalid courseLayoutMargin')
  if (typeof isLandscape !== 'boolean') throw new TypeError('Expected boolean isLandscape')
  if (!Number.isFinite(frameMargin) || frameMargin < 25 || frameMargin >= 1485)
    throw new RangeError('frameMargin must fit the 25 m frame and leave space inside G3')
  if (typeof title !== 'string' || !title.trim()) throw new TypeError('Expected a title')
  const {x1,x2,inkHeight} = measureTitleText(title)
  const aspect = (x2-x1)/inkHeight
  const configurations = parametersForTitle(title,aspect)
  if (!(aspect > 0 && Number.isFinite(aspect))) throw new RangeError('Invalid title dimensions')
  const w = (isLandscape ? 4200 : 2970)-2*frameMargin
  const d = (isLandscape ? 2970 : 4200)-2*frameMargin
  return ['TL','TR','BR','BL'].flatMap(corner=>{
    const points = pointSequence.map(([x,y])=>[
      w/2+(corner[1]==='L' ? x : -x), d/2+(corner[0]==='T' ? -y : y)
    ])
    return ['H','I','V'].map(mode=>{
      const result = evaluateCorner(points,courseLayoutMargin,corner,mode,aspect,w,d,configurations)
      const {goodnessNumber,minimumDistance} = result ?? {goodnessNumber:null,minimumDistance:null}
      const feasible = goodnessNumber !== null
      return {configuration:corner+'-'+mode,feasible,goodnessNumber,minimumDistance}
    })
  })
}
