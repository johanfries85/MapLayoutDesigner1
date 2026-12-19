import { measureTitleText } from './title_outline.mjs'

export const defaultCourseMargin = 400 // ground metres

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
    if (mode === 'V') course((top ? 1.45 : 1.68)*h,blockY+stackHeight+(top ? 0.87 : 0.28)*h)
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

// Segment vs axis-aligned rectangle. First test for interior intersection
// on the two box axes and the segment normal. Otherwise the closest pair
// includes a segment endpoint or a rectangle corner.
function segmentDistance([l,t,r,b], [x,y], [u,v], cutoff=Infinity) {
  const dx = u-x, dy = v-y
  const gx = Math.max(l-Math.max(x,u),Math.min(x,u)-r)
  const gy = Math.max(t-Math.max(y,v),Math.min(y,v)-b)
  if (gx >= cutoff || gy >= cutoff) return Infinity
  const len2 = dx*dx+dy*dy
  if (gx < 0 && gy < 0 && (!len2 ||
      Math.abs(dx*(t+b-2*y)-dy*(l+r-2*x)) < Math.abs(dx)*(b-t)+Math.abs(dy)*(r-l))) return -1 // interior overlap
  const distance = (a,c) => Math.hypot(Math.max(l-a,0,a-r),Math.max(t-c,0,c-b))
  let best = Math.min(distance(x,y),distance(u,v))
  if (!len2) return best
  for (const a of [l,r]) for (const c of [t,b]) {
    const s = ((a-x)*dx+(c-y)*dy)/len2
    if (s > 0 && s < 1) best = Math.min(best,Math.hypot(a-x-s*dx,c-y-s*dy))
  }
  return best
}

function conflicts(box,a,b,margin) {
  return segmentDistance(box,a,b,margin) < margin
}

function clearance(points,boxes) {
  let best = Infinity
  for (const box of boxes) {
    for (let j=0;j<points.length;j++) {
      best = Math.min(best,segmentDistance(box,points[j],points[j+1] ?? points[j],best))
      if (best <= 0) return 0
    }
  }
  return best
}

function maximize(points,margin,corner,mode,aspect,w,d) {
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
  if (margin === null) return high // Frame fit only, even if the course crosses a box.

  // For ONE box and ONE leg the forbidden heights form an interval:
  // interpolating two colliding point pairs preserves a gap below margin.
  // The union need not be connected. Skip only a proven forbidden interval,
  // then recheck every pair, including ones clear at the previous height.
  const at = h => components(corner,mode,h,h*aspect)
  search: while (true) {
    const boxes = at(high)
    for (let i=0;i<boxes.length;i++) {
      for (let j=0;j<points.length;j++) {
        const a = points[j], b = points[j+1] ?? a
        if (!conflicts(boxes[i],a,b,margin)) continue
        if (conflicts(at(low)[i],a,b,margin)) return null
        let valid = low, invalid = high
        while (invalid-valid > 1e-8) {
          const mid = (valid+invalid)/2
          if (conflicts(at(mid)[i],a,b,margin)) invalid = mid
          else valid = mid
        }
        high = valid
        continue search
      }
    }
    return high
  }
}

/**
 * Evaluate all 12 Setup 2 configurations without breaking ties.
 * Coordinates are [east,north] in metres from the A3 centre at 1:10,000.
 * goodnessNumber is the maximum feasible printed title height H in ground
 * metres (title width 1000..1250 m), directly usable by the layout designer.
 * Exact margin contact is allowed. At zero margin, interiors may not overlap.
 * minimumDistance is the closest course clearance at that H, in metres.
 * For infeasible results report the best attainable clearance instead,
 * or null when no permitted title height fits the frame.
 */
export function evaluate_layout_configurations(pointSequence,courseMargin=defaultCourseMargin,title,isLandscape,frameMargin=42) {
  if (!Array.isArray(pointSequence) || !pointSequence.length ||
      pointSequence.some(p=>!Array.isArray(p) || p.length!==2 || !p.every(Number.isFinite)))
    throw new TypeError('Expected a nonempty sequence of finite [x,y] pairs')
  if (!Number.isFinite(courseMargin) || courseMargin < 0) throw new RangeError('Invalid courseMargin')
  if (typeof isLandscape !== 'boolean') throw new TypeError('Expected boolean isLandscape')
  if (!Number.isFinite(frameMargin) || frameMargin < 25 || frameMargin >= 1485)
    throw new RangeError('frameMargin must fit the 25 m frame and leave space inside G3')
  if (typeof title !== 'string' || !title.trim()) throw new TypeError('Expected a title')
  const {x1,x2,inkHeight} = measureTitleText(title)
  const aspect = (x2-x1)/inkHeight
  if (!(aspect > 0 && Number.isFinite(aspect))) throw new RangeError('Invalid title dimensions')
  const w = (isLandscape ? 4200 : 2970)-2*frameMargin
  const d = (isLandscape ? 2970 : 4200)-2*frameMargin
  return ['TL','TR','BR','BL'].flatMap(corner=>{
    const points = pointSequence.map(([x,y])=>[
      w/2+(corner[1]==='L' ? x : -x), d/2+(corner[0]==='T' ? -y : y)
    ])
    return ['H','I','V'].map(mode=>{
      const heightFor = margin => maximize(points,margin,corner,mode,aspect,w,d)
      const goodnessNumber = heightFor(courseMargin)
      const feasible = goodnessNumber !== null
      let minimumDistance = null
      if (feasible) {
        minimumDistance = clearance(points,components(corner,mode,goodnessNumber,goodnessNumber*aspect))
      } else if (heightFor(null) !== null) {
        // Unlike H, feasible margin thresholds are monotone. Find the largest
        // achievable clearance to sub-millimetre accuracy for diagnostics.
        let low = 0, high = courseMargin
        if (heightFor(0) !== null) {
          while (high-low > 0.0001) {
            const mid = low+(high-low)/2
            if (mid === low || mid === high) break
            if (heightFor(mid) === null) high = mid
            else low = mid
          }
        }
        minimumDistance = low
      }
      return {configuration:corner+'-'+mode,feasible,goodnessNumber,minimumDistance}
    })
  })
}
