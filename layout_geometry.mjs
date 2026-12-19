import { largestEmptyTriangle, boulderExclusionRangeFactors } from './logo_layout.mjs'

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

// Coordinates in metres, measured inward from the selected G3 corner.
export function boulderRemovalArea(corner,mode,h,aspect,namedBoxes) {
  const disposition = {H:'horizontal',I:'intermediate',V:'vertical'}[mode]
  return {
    polygon:cornerPolygon(components(corner,mode,h,h*aspect,namedBoxes)),
    radius:h*boulderExclusionRangeFactors[disposition]
  }
}
