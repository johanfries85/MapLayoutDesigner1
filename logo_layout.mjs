// All coordinates are in page millimetres. Prefer the largest available
// space, up to 50 mm wide, with 5 mm clearance from other graphics.
export function placeDetails(ratio, creditWidth, rows, {left,right,top,bottom}, stack, arrow) {
  const gap = 5
  const creditHeight = rows ? 2+3*rows : 0
  let best = null
  function fit(x1,x2,y1,y2,anchorRight,centerY=false) {
    if (x2<=x1 || y2<=y1) return
    // Keep credits at 6 pt and resize the logo to fit.
    const scale = creditWidth && creditWidth <= x2-x1 && creditHeight <= y2-y1 ? 1 : 0
    const width = ratio ? Math.min(50,x2-x1,(y2-y1-creditHeight*scale)*ratio) : 0
    const height = ratio ? width/ratio : 0
    const score = scale*50+width
    if (score <= (best?.score ?? 0)) return
    const x = w => anchorRight ? x2-w : x1
    const y = centerY ? (y1+y2-height-creditHeight*scale)/2 : y1
    best = {score,logo:width>0 ? {x:x(width),y,width,height} : null,
      credit:scale ? {x:x(creditWidth*scale),y:y+height,scale} : null}
  }
  if (!stack) {
    fit(left,right,top,bottom,false,true)
    return best
  }
  const start = Math.min(stack.left,arrow?.left ?? stack.left)
  const end = Math.max(stack.right,arrow?.right ?? stack.right)
  const below = stack.baseline+gap
  const vertical = arrow && arrow.bottom > stack.baseline
  if (vertical) {
    fit(left,arrow.left-gap,below,bottom,false)
    fit(arrow.right+gap,right,below,bottom,true)
    fit(left,right,arrow.bottom+gap,bottom,stack.right === right)
  } else {
    fit(left,right,below,bottom,stack.left-left > right-stack.right)
  }
  fit(left,start-gap,top,bottom,false,true)
  fit(end+gap,right,top,bottom,true,true)
  return best
}
