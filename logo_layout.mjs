// All coordinates are in page millimetres. Prefer the largest available
// space, up to 50 mm wide, with 5 mm clearance from other graphics.
export function placeLogo(ratio, {left,right,top,bottom}, stack, arrow) {
  const gap = 5
  let best = null
  function fit(x1,x2,y1,y2,anchorRight,centerY=false) {
    const width = Math.min(50,x2-x1,(y2-y1)*ratio)
    if (width <= (best?.width ?? 0)) return
    const height = width/ratio
    best = {x:anchorRight ? x2-width : x1,
      y:centerY ? (y1+y2-height)/2 : y1,width,height}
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
