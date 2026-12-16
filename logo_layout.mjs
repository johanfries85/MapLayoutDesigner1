// All coordinates are in page millimetres. Prefer the largest available
// space, up to 50 mm wide, with 5 mm clearance from other graphics.
export function placeDetails(ratio, creditWidth, rows, {left,right,top,bottom}, stack, arrow) {
  const gap = 5
  const creditHeight = rows ? 2+3*rows : 0
  let best = null
  function fit(x1,x2,y1,y2,anchorRight,centerY=false) {
    if (x2<=x1 || y2<=y1) return
    const w = x2-x1, h = y2-y1
    const x = width => anchorRight ? x2-width : x1
    // Try the explanation beside the logo and credits, beside just the logo,
    // or stacked above both. Keep the text at its printed size.
    if (w >= Math.max(gameBox.width,creditWidth || 0) && h >= gameBox.height) {
      for (const mode of ['columns','row','stack']) {
        const columns = mode === 'columns'
        const stacked = mode === 'stack'
        const available = stacked ? w : w-gameBox.width-3
        if (columns && available < creditWidth) continue
        const room = h-creditHeight-(stacked ? gameBox.height+2 : 0)
        const width = ratio ? Math.min(50,available,room*ratio) : 0
        if (ratio && width < 10) continue
        const height = ratio ? width/ratio : 0
        const block = height+creditHeight
        const total = columns ? Math.max(gameBox.height,block) :
          stacked ? gameBox.height+2+block : Math.max(gameBox.height,height)+creditHeight
        if (total > h || 200+width <= (best?.score ?? 0)) continue
        const y = centerY ? (y1+y2-total)/2 : y1
        const side = anchorRight ? x1 : x2-gameBox.width
        const logoY = stacked ? y+gameBox.height+2 : y
        best = {score:200+width,
          info:{x:stacked ? x(gameBox.width) : side,y,...gameBox},
          logo:ratio ? {x:x(width),y:logoY,width,height} : null,
          credit:rows ? {x:x(creditWidth),y:columns ? y+height : y+total-creditHeight,scale:1} : null}
      }
    }
    // Keep credits at 6 pt and resize the logo to fit.
    const scale = creditWidth && creditWidth <= x2-x1 && creditHeight <= y2-y1 ? 1 : 0
    const width = ratio ? Math.min(50,x2-x1,(y2-y1-creditHeight*scale)*ratio) : 0
    const height = ratio ? width/ratio : 0
    const score = scale*50+width
    if (score <= (best?.score ?? 0)) return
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
  const below = stack.baseline+2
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
export const gameBox = {width:66,height:19}

export function courseInfoTop(baseline,arrow,logo,credit,rows,info) {
  return 3+Math.max(baseline,arrow?.bottom ?? 0,
    logo ? logo.y+logo.height : 0,credit ? credit.y+2+3*rows : 0,
    info ? info.y+info.height : 0)
}

export function fitTitle(target,start,end,height,gap) {
  // Allow 11 mm for three credits and 2 mm above and below the details.
  const latest = end-gap-gameBox.height-11-4
  return Math.max(start+height+2,Math.min(target,latest))
}
