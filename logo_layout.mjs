// Radius of the boulder removal area in multiples of title height H.
export const boulderExclusionRangeFactors = Object.freeze({
  vertical:0.57, horizontal:0.39, intermediate:0.36
})

// Page millimetres. Keep all components at their intended print size.
export function placeDetails(ratio, creditWidth, rows, area, stack, arrow, position='auto') {
  const {left,right,top,bottom,centerX} = area
  const gap = 5
  const logo = ratio ? {width:50,height:50/ratio} : null
  const info = {width:60,height:14}
  const credit = rows ? {width:creditWidth,height:2+3*rows} : null
  if (area.bottomCorner?.split && (position==='auto' || position==='row')) {
    const y = stack.baseline-6.66-gap-Math.max(info.height,logo?.height ?? 0)
    return {mode:'row',info:{x:stack.right-info.width,y,...info},
      logo:logo ? {x:stack.left,y,...logo} : null,
      credit:credit ? {x:(arrow?.left ?? stack.left)-gap-credit.width,y:area.bottomCorner.titleBottom-credit.height,scale:1} : null,
      overflow:y<top}
  }
  const rowWidth = info.width+(logo ? logo.width+gap : 0)+(credit ? credit.width+gap : 0)
  const aspectRatio = area.aspectRatio ?? (right-left)/(bottom-top)
  const wideStrip = stack && logo && credit && right-left >= rowWidth && aspectRatio >= 2
  const acrossMap = wideStrip && Math.abs((left+right)/2-centerX)<0.001
  const mirrored = wideStrip && !acrossMap && stack.left+stack.right > 2*centerX
  if (wideStrip && area.atTop && arrow && (position==='auto' || position==='row')) {
    const creditX = mirrored ? Math.min(stack.left,arrow.left)-gap-creditWidth : Math.max(stack.right,arrow.right)+gap
    const y = stack.baseline+gap
    // Keep the logo toward the map center and clear of a lower arrow.
    const span = info.width+gap+logo.width
    let x = mirrored ? right-span : left
    if (arrow.bottom > y) x = mirrored ? Math.max(x,arrow.right+gap) : Math.min(x,arrow.left-gap-span)
    // Credits may cross G8 or G9 without forcing the group into a single row.
    if (x >= (area.frameLeft ?? left) && x+span <= (area.frameRight ?? right)) {
      return {
        mode:'row',
        credit:{x:creditX,y:top,scale:1},
        info:{x:mirrored ? x+logo.width+gap : x,y,...info},
        logo:{x:mirrored ? x : x+info.width+gap,y,...logo},
        overflow:creditX<left || creditX+creditWidth>right || y+Math.max(info.height,logo.height)>bottom
      }
    }
  }
  const modes = position !== 'auto' ? [position] : area.bottomCorner ? ['above'] :
    wideStrip ? ['row'] : stack && bottom-top >= 60 ? ['above'] : ['row','beside','above']
  let best
  for (const mode of modes) {
    // Each column is a left-aligned stack, ordered from the map center out.
    const columns = (mode === 'row' ? [[logo],[info],[credit]] :
      mode === 'beside' ? [[logo],[info,credit]] : [[logo,info,credit]])
      .map(items=>items.filter(Boolean)).filter(items=>items.length)
    const widths = columns.map(items=>Math.max(...items.map(item=>item.width)))
    const width = widths.reduce((a,b)=>a+b+gap,-gap)
    const height = Math.max(...columns.map(items=>items.reduce((h,item,i)=>
      h+item.height+(i ? item===credit ? 2 : gap : 0),0)))
    let x = left, y = top
    if (area.bottomCorner && mode === 'above') {
      x = area.bottomCorner.right ? area.frameRight-gap-width : area.frameLeft+gap
      y += area.bottomCorner.shift
    } else if (stack) {
      const start = Math.min(stack.left,arrow?.left ?? stack.left)
      const end = Math.max(stack.right,arrow?.right ?? stack.right)
      const openLeft = start-left > right-end
      if (mode === 'row' && wideStrip) {
        x = acrossMap ? (area.frameLeft ?? left)+gap : left+(right-left-width)/2
        y = Math.max(stack.baseline,arrow?.bottom ?? 0)+gap
      } else if (Math.max(start-left,right-end) >= width+gap) {
        x = openLeft ? left : right-width
      } else {
        x = openLeft ? right-width : left
        y = stack.baseline+gap
        if (arrow && arrow.bottom > stack.baseline) {
          if (arrow.left-left >= width+gap) x = left
          else if (right-arrow.right >= width+gap) x = right-width
          else y = arrow.bottom+gap
        }
      }
    }
    const excess = Math.max(0,width-(right-left),y+height-bottom)
    const score = excess*1000+Math.max(width/(right-left),height/Math.max(1,bottom-y))
    if (best && best.score <= score) continue
    const mirror = logo && (mode==='row' && acrossMap || x+width/2 < centerX)
    let offset = 0
    const result = {mode,score,overflow:excess>0,info:null,logo:null,credit:null}
    columns.forEach((items,i)=>{
      const colX = mirror ? x+width-offset-widths[i] : x+offset
      let cy = y
      for (const item of items) {
        if (item===credit) result.credit = {x:colX,y:cy,scale:1}
        else result[item===logo ? 'logo' : 'info'] = {x:colX,y:cy,...item}
        cy += item.height+(item===info ? 2 : gap)
      }
      offset += widths[i]+gap
    })
    if (mode === 'above' && result.logo) {
      result.logo.x -= result.logo.width*(area.logoInset ?? 0)
    }
    if (area.bottomCorner && !area.bottomCorner.sideArrow && mode === 'above' && arrow) {
      // 16 page mm = 160 m from the adjacent text edge.
      result.arrowShift = area.bottomCorner.right
        ? result.info.x-16-arrow.right
        : result.info.x+(creditWidth || info.width)+16-arrow.left
    }
    best = result
  }
  return best
}

export function courseInfoTop(baseline,arrow,logo,credit,rows,info) {
  return 3+Math.max(baseline,arrow?.bottom ?? 0,
    logo ? logo.y+logo.height : 0,credit ? credit.y+2+3*rows : 0,
    info ? info.y+info.height : 0)
}

export function fitTitle(target,start,end,height,gap) {
  // Allow 11 mm for three credits and 2 mm above and below the details.
  const latest = end-gap-19-11-4
  return Math.max(start+height+2,Math.min(target,latest))
}
// Use the space above the title in tall, narrow reservations.
export function fitsAboveTitle(top,aspectRatio,titleTop,arrowHeight,gap) {
  return aspectRatio < 1 && titleTop-gap-arrowHeight >= top
}
export function bottomCornerLayout(top,bottom,target,titleHeight,right=false,split=false,outer=13) {
  const titleBottom = bottom-outer
  const baseline = titleBottom-titleHeight-13
  const shift = baseline-Math.max(top+70,target-titleHeight-13)
  return {right,baseline,titleBottom,arrowBottom:baseline-6.66-13,shift,split,
    courseTop:split ? top : top+shift-10}
}

// Measure distances from the corner being cut off. With triangle legs a,b,
// each nearest object corner (p,q) must satisfy p/a + q/b >= 1.
// In u=1/a, v=1/b these are half-planes. Minimizing log(u)+log(v)
// maximizes the removed area. This concave minimum occurs at a vertex.
export function largestEmptyTriangle(width,height,points) {
  const constraints = [[width,0],[0,height],...points]
  let best = null
  for (let i=0;i<constraints.length;i++) {
    const [p,q] = constraints[i]
    for (let j=0;j<i;j++) {
      const [r,s] = constraints[j]
      const det = p*s-q*r
      if (!det) continue
      const u = (s-q)/det, v = (p-r)/det
      if (u<=0 || v<=0 || constraints.some(([x,y])=>x*u+y*v < 1-1e-9)) continue
      if (!best || u*v < best.product) best = {a:1/u,b:1/v,product:u*v}
    }
  }
  return best
}
