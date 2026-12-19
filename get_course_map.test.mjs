import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { get_course_map, previewCourseMap, layoutDefaults } from './get_course_map.mjs'
import { placeDetails } from './logo_layout.mjs'
import { evaluate_layout_configurations } from './evaluate_layout_configurations.mjs'

test('stacked text aligns with the L inside the logo', () => {
  const {logo,info,credit} = placeDetails(3,65,3,
    {left:20,right:110,top:5,bottom:100,centerX:150,logoInset:184/2172},null,null,'above')
  assert.equal(info.x,logo.x+logo.width*184/2172)
  assert.equal(credit.x,info.x)
})

test('automatic game information placement adapts to space and faces the map center', () => {
  for (const [right,bottom,mode] of [[200,20,'row'],[130,35,'beside'],[75,65,'above']]) {
    for (const centerX of [-100,300]) {
      const {logo,info,credit,mode:actual} = placeDetails(3,65,3,{left:0,right,top:0,bottom,centerX})
      assert.equal(actual,mode)
      if (mode==='above') assert.equal(logo.x,info.x)
      else assert.equal(logo.x>info.x,centerX>0)
      if (mode==='row') assert.equal(credit.y,info.y)
      else assert.equal(credit.x,info.x)
    }
  }
})
import { numberShape, placeNumber } from './number_placement.mjs'

test('a boulder 10 m from the rightmost ink moves the number exactly 10 m left', () => {
  const shape = numberShape(12,6.858)
  const [x,y] = shape.edges.reduce((a,b)=>a[0]>b[0]?a:b)
  const boulder = [8.64+x/1000+1.39,y/1000]
  assert.deepEqual(placeNumber(shape,[8.64,0],[boulder],0.39,10),[7.64,0])
  assert.deepEqual(placeNumber(shape,[7.64,0],[boulder],0.39,10),[7.64,0])
})

// Square ink gives exact distances for testing the search constraints.
function square(r) {
  return {extent:Math.SQRT2*r,edges:[
    [-r,-r,r,-r],[r,-r,r,r],[r,r,-r,r],[-r,r,-r,-r]
  ]}
}

test('the nearest move must keep all ink at least 30 m from the control centre', () => {
  const shape = square(1000)
  assert.deepEqual(placeNumber(shape,[5,0],[[7.39,0]],0.39,10),[4,0])
  const [x,y] = placeNumber(shape,[5,0],[[7,0]],0.39,10)
  assert.ok(Math.hypot(Math.max(0,Math.abs(x)-1),Math.max(0,Math.abs(y)-1))>=3)
  assert.ok(Math.hypot(5-x,y)<5)
  assert.notDeepEqual([x,y],[5,0])
})

test('overlap permits a 49.99 m move but never 50 m or more', () => {
  const move = r => placeNumber(square(r),[12,0],[[12,0]],0.39,10)
  const [x,y] = move(2609)
  assert.equal(Math.round(Math.hypot(x-12,y)*1000),4999)
  assert.deepEqual(move(2610),[12,0])
  assert.deepEqual(move(3000),[12,0])
})

test('course geometry and line clearances at 1:10000', t => {
  const dir = mkdtempSync(join(tmpdir(),'course-'))
  t.after(()=>rmSync(dir,{recursive:true}))
  const files = ['map.csv','map.json','course.csv','course.json'].map(n=>join(dir,n))
  writeFileSync(files[0],'x,y\n900,900\n')
  writeFileSync(files[1],JSON.stringify({map_id:'a'}))
  writeFileSync(files[3],JSON.stringify({map_id:'a',course_seed:1,isPortraitOrientation:false}))
  writeFileSync(files[2],'x,y\n0,0\n0,200\n200,200\n200,0\n')
  const course = get_course_map(...files,undefined,'','#335577').svg.split('<g id="course"')[1]
  assert.match(course,/^ fill="none" stroke="#A626FF"/)
  assert.equal(course.match(/fill="#A626FF"/g)?.length,2)
  assert.match(course,/stroke-width="0\.52"/)
  const [,tip,back] = course.match(/rotate\(-90\)" d="M(\S+) 0 L(\S+) 4\.5 V-4\.5 Z"/)
  assert.ok(Math.abs(Math.hypot(tip-back,4.5)-9)<1e-9)
  assert.equal(Number(tip)+2*back,0)
  assert.deepEqual([...course.matchAll(/<circle r="([^"]+)"/g)].map(m=>Number(m[1])),[3.75,3.75,4.5,3])
  assert.deepEqual([...course.matchAll(/<path d="([^"]+)"/g)].map(m=>m[1]),[
    'M210 142.304 L210 133.25',
    'M214.75 128.5 L225.25 128.5',
    'M230 133.25 L230 143'
  ])
  assert.deepEqual([...course.matchAll(/aria-label="(\d+)"/g)].map(m=>m[1]),['1','2'])
  assert.ok(course.includes(numberShape(1,85.725/10).path))
  writeFileSync(files[2],'x,y\n0,0\n110,0\n')
  assert.doesNotMatch(get_course_map(...files).svg,/<path d=|aria-label="\d+"/)
})

test('final boulders respect G3 and only the winning buffered polygon',t=>{
  const dir = mkdtempSync(join(tmpdir(),'clearing-'))
  t.after(()=>rmSync(dir,{recursive:true}))
  const files = ['map.csv','map.json','course.csv','course.json'].map(n=>join(dir,n))
  writeFileSync(files[1],JSON.stringify({map_id:'a',generation:{seed:1}}))
  writeFileSync(files[2],'x,y\n0,0\n100,50\n')
  writeFileSync(files[3],JSON.stringify({map_id:'a',course_seed:1,isPortraitOrientation:false}))
  writeFileSync(files[0],'x,y\n0,0\n')
  const {layout_configuration:choice,layout_boxes_mm:boxes} = get_course_map(...files).metaData
  const [corner,mode] = choice.configuration.split('-')
  const left = corner[1]==='L', top = corner[0]==='T'
  const edge = Math.max(...Object.values(boxes).map(b=>10*(left ? b.x+b.width : 420-b.x)-42))
  const buffer = choice.goodnessNumber*{V:0.57,H:0.39,I:0.36}[mode]
  const point = (x,y)=>[(left?1:-1)*(x-2058),(top?1:-1)*(1443-y)]
  const keep = [point(edge+buffer+1,1),point(4116,2886)]
  const remove = [point(1,1),point(edge+buffer-1,1),point(4117,2886)]
  writeFileSync(files[0],'x,y\n'+[...keep,...remove].join('\n'))
  const dots = get_course_map(...files).svg.split('id="boulders"')[1].split('</g>')[0]
  assert.equal(dots.match(/<circle/g)?.length,keep.length)
  for (const [x,y] of keep) {
    assert.ok(dots.includes(`cx="${Number((210+x/10).toFixed(3))}" cy="${Number((148.5-y/10).toFixed(3))}"`))
  }
})

test('four exported files use the same transform and map ID', t => {
  const dir = mkdtempSync(join(tmpdir(),'layout-'))
  t.after(()=>rmSync(dir,{recursive:true}))
  const files = ['boulders.csv','boulders_metadata.json','course_points.csv','course_points_metadata.json'].map(n=>join(dir,n))
  const csv = 'x,y\r\n0,0\r\n100,50\r\n'
  const bounds = {shape:'circle',center_x:10,center_y:20,radius:95}
  writeFileSync(files[1],JSON.stringify({map_id:'a',bounds,generation:{seed:127}}))
  writeFileSync(files[2],csv)
  for (const [isPortraitOrientation,width,height,x,y] of [
    [false,420,297,220,143.5],
    [true,297,420,158.5,205]
  ]) {
    const edge = width*5-42
    writeFileSync(files[0],csv+`-2500,0\n${edge},0\n${edge+1},0\n0,${height*5-41}\n`)
    writeFileSync(files[3],JSON.stringify({map_id:'a',course_seed:2,isPortraitOrientation}))
    const {svg,metaData} = get_course_map(...files)
    const candidates = evaluate_layout_configurations([[0,0],[100,50]],400,'Boulder Forest 127',!isPortraitOrientation)
    const [winner] = candidates.filter(r=>r.feasible).sort((a,b)=>
      b.goodnessNumber-a.goodnessNumber || b.minimumDistance-a.minimumDistance)
    assert.deepEqual(metaData.layout_configuration,winner)
    assert.equal(metaData.course_margin_m,400)
    const withMargin = margin => get_course_map(...files,undefined,'',undefined,margin)
    assert.equal(withMargin(0).metaData.course_margin_m,0)
    assert.throws(()=>withMargin(-1),/Invalid courseLayoutMargin/)
    assert.throws(()=>withMargin(5000),/No feasible layout configuration.*5000 m/)
    const titleBox = metaData.layout_boxes_mm.title
    assert.equal(titleBox.height,winner.goodnessNumber/10)
    assert.ok(svg.split('id="map-title"')[1].includes(`translate(${titleBox.x} ${titleBox.y+titleBox.height})`))
    assert.doesNotMatch(svg,/NaN|undefined|id="map-information"/)
    assert.equal(metaData.scale_denominator,10000)
    assert.deepEqual(metaData.page_mm,{width,height})
    assert.deepEqual(metaData.center_m,[0,0])
    assert.deepEqual(metaData.course_points_mm,[[width/2,height/2],[x,y]])
    assert.ok(svg.includes(`viewBox="0 0 ${width} ${height}"`))
    assert.doesNotMatch(svg,/id="a3"/)
    const outside = `cx="${width/2-250}" cy="${height/2}"`
    assert.ok(!svg.includes(outside))
    const preview = previewCourseMap(...files).svg
    assert.ok(preview.includes(`viewBox="${width/2-255} ${height/2-255} 510 510"`))
    const frame = `<rect id="frame" x="2.95" y="2.95" width="${width-5.9}" height="${height-5.9}" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round"/>`
    assert.ok(svg.includes('color="#dd5400"'))
    assert.ok(svg.includes(frame))
    assert.ok(preview.includes(frame))
    assert.ok(preview.includes(outside))
    assert.ok(svg.includes(`cx="${width-4.2}" cy="${height/2}"`))
    const wider = previewCourseMap(...files,undefined,'',100)
    assert.equal(wider.metaData.frame_mm.innerInset,10)
    assert.ok(wider.svg.includes('<rect id="a3-inset" x="10" y="10"'))
    assert.ok(wider.svg.includes('<rect id="frame" x="8.75" y="8.75"'))
    assert.ok(wider.svg.split('id="excluded-boulders"')[1].includes(`cx="${width-4.2}" cy="${height/2}"`))
    assert.throws(()=>previewCourseMap(...files,undefined,'',24),/margin/)
    const red = preview.split('id="excluded-boulders"')[1].split('</g>')[0]
    for (const margin of [`cx="${width-4.1}" cy="${height/2}"`,`cx="${width/2}" cy="4.1"`]) {
      assert.ok(!svg.includes(margin))
      assert.ok(red.includes(margin))
    }
    assert.match(preview, /id="a3-label"[^>]*>G1<\/text>/)
    assert.ok(preview.includes(`id="a3-inset" x="4.2" y="4.2" width="${width-8.4}" height="${height-8.4}" fill="none"`))
    assert.match(preview, /id="a3-inset-label"[^>]*>G3<\/text>/)
    assert.doesNotMatch(svg, /a3-inset/)
    assert.doesNotMatch(preview, /id="map-information-label"/)
    assert.doesNotMatch(preview, /id="vertical-guides"/)
    assert.ok(preview.includes(`<rect id="a3" width="${width}" height="${height}" fill="none"`))
    assert.ok(svg.includes(`cx="${x}" cy="${y}"`))
    assert.ok(svg.includes(`translate(${x} ${y})`))
    assert.doesNotMatch(svg,/id="map-information"/)
  }
  const rect = {left:-2100,right:0,top:1485,bottom:0}
  function checkArrow(svg,onLeft,above=false) {
    const [,x,y] = svg.match(/id="ruler" transform="translate\((\S+) ([^)]+)\)/)
    const [,ink,titleX,base,size] = svg.match(/data-ink-width="([^"]+)" transform="translate\((\S+) ([^)]+)\) scale\(([^)]+)\)/)
    const [,bHeight,ax,ay,scale,origin] = svg.match(/id="north-arrow" fill="currentColor"[^>]+data-b-height="([^"]+)"[^>]+transform="translate\((\S+) ([^)]+)\) scale\(([^)]+)\)">\s*<g transform="translate\((\S+) -109\)"/)
    const barBottom = Number(y)-4.6+0.16
    assert.equal(Number(origin),onLeft ? -147 : -11)
    const edge = Number(titleX)+(onLeft ? ink*size : 0)
    if (!above) assert.ok(Math.abs(ax-edge)<1e-6)
    assert.ok(Math.abs(Number(x)+(onLeft ? 100 : 0)-edge)<1e-6)
    if (above) {
      const infoX = Number(svg.match(/id="game-info" transform="translate\((\S+)/)[1])
      assert.ok(Math.abs(infoX-Number(ax)-136*scale-16)<1e-6)
      assert.ok(Math.abs(Number(ay)+176*scale-(y-6.66-13))<1e-6)
      assert.ok(Number(y)<Number(base)-13)
      assert.ok(Math.abs(Number(base)-(297-4.2-13))<1e-6)
      return
    }
    assert.ok(Math.abs(ay-barBottom-21)<1e-6)
    assert.ok(Math.abs(scale*265-(barBottom-(base-bHeight*size)))<1e-6)
  }
  function renderInfo(selectedMapInformationRectangle) {
    writeFileSync(files[3],JSON.stringify({map_id:'a',course_seed:2,isPortraitOrientation:false,selectedMapInformationRectangle}))
    return previewCourseMap(...files).svg
  }
  assert.match(renderInfo(rect), /id="map-information" d="M0 0 H210 V148.5 H0 Z" fill="none"/)
  assert.doesNotMatch(renderInfo(rect).split('id="excluded-boulders"')[0], /cx="210" cy="148.5"/)
  assert.doesNotMatch(get_course_map(...files).svg, /-label"/)
  assert.doesNotMatch(renderInfo(rect), /vertical-guides/)
  const pair = previewCourseMap(...files).svg
  const bottomLeftSvg = renderInfo({left:-2100,right:-700,bottom:-1485,top:800})
  const [tx,ty,scale] = bottomLeftSvg.match(/id="map-title"[^>]*translate\((\S+) ([^)]+)\) scale\(([^)]+)/).slice(1).map(Number)
  const [rx,ry] = bottomLeftSvg.match(/id="ruler" transform="translate\((\S+) ([^)]+)/).slice(1).map(Number)
  const [ax,ay] = bottomLeftSvg.match(/id="north-arrow"[^>]*translate\((\S+) ([^)]+)/).slice(1).map(Number)
  const inkWidth = Number(bottomLeftSvg.match(/data-ink-width="([^"]+)"/)[1])
  assert.ok(Math.abs(tx+inkWidth*scale-rx-100)<1e-6)
  const arrowScale = Number(bottomLeftSvg.match(/id="north-arrow"[^>]*scale\(([^)]+)/)[1])
  const textWidth = Number(bottomLeftSvg.match(/id="credits"[^>]*data-width="([^"]+)/)?.[1] ?? 60)
  assert.ok(Math.abs(ax-136*arrowScale-(4.2+5+textWidth)-16)<1e-6)
  assert.ok(ay<ry && ry<ty)
  assert.ok(Math.abs(297-4.2-ty-13)<1e-6)
  const shortRight = renderInfo({left:900,right:2100,top:-564,bottom:-1485})
  const [titleX,titleY] = shortRight.match(/id="map-title"[^>]*translate\((\S+) ([^)]+)/).slice(1).map(Number)
  const [ruleX,ruleY] = shortRight.match(/id="ruler" transform="translate\((\S+) ([^)]+)/).slice(1).map(Number)
  assert.ok(Math.abs(420-4.2-titleX-100-7.9)<1e-6)
  assert.ok(Math.abs(297-4.2-titleY-7.9)<1e-6)
  assert.equal(ruleX,titleX)
  assert.ok(ruleY<titleY)
  const narrowLeft = renderInfo({left:-2100,right:-900,top:-564,bottom:-1485})
  const squareLeft = renderInfo({left:-2100,right:-900,top:-345,bottom:-1485,
    roundedCorner:{x:-900,y:-345,radius:200}})
  assert.match(squareLeft,/data-side-arrow="false"[^>]*data-bottom-corner="true"/)
  assert.equal(squareLeft.match(/id="map-title"[^>]+/)[0],narrowLeft.match(/id="map-title"[^>]+/)[0])
  const [leftX,leftY] = narrowLeft.match(/id="map-title"[^>]*translate\((\S+) ([^)]+)/).slice(1).map(Number)
  assert.ok(Math.abs(leftX-4.2-7.9)<1e-6)
  assert.ok(Math.abs(297-4.2-leftY-7.9)<1e-6)
  renderInfo(rect)
  assert.doesNotMatch(pair,/id="logo"/)
  assert.doesNotMatch(pair,/id="map-credit"/)
  const creditMap = join(dir,'credit.json')
  writeFileSync(creditMap,JSON.stringify({map_id:'a',generation:{
    seed:1,generator:'Forest & Hills',git_commit_hash:'a6d25ac2fd19b30a8af2027a686c10c4f498464e'
  }}))
  const credited = get_course_map(files[0],creditMap,files[2],files[3])
  renderInfo({left:-2100,right:290,top:-580,bottom:-1485})
  const strip = previewCourseMap(files[0],creditMap,files[2],files[3])
  const {credits_mm:stripCredits,game_info_mm:stripInfo} = strip.metaData
  const stripY = Number(strip.svg.match(/id="map-title"[^>]*translate\(\S+ ([^)]+)/)[1])
  assert.equal(stripCredits.x,stripInfo.x)
  assert.ok(stripInfo.y<stripCredits.y && stripCredits.y<stripY)
  assert.ok(Math.abs(stripY-(297-4.2-13))<1e-6)
  assert.match(strip.svg,/data-side-arrow="true"/)
  renderInfo(rect)
  assert.ok(credited.metaData.layers.includes('map-credit'))
  assert.match(credited.svg,/id="map-credit" fill="#666666"/)
  assert.ok(credited.svg.replace(/<[^>]+>/g,'').includes(
    'Map generated by Forest &amp; Hills, seed 1 (rev. a6d25ac).'))
  assert.doesNotMatch(credited.svg,/id="course-credit"/)
  const creditCourse = join(dir,'course-credit.json')
  writeFileSync(creditCourse,JSON.stringify({map_id:'a',course_seed:2,
    selectedMapInformationRectangle:rect,generation:{generator:'CourseSetter1',git_commit_hash:'7b88c6d4b6f315a730c56758bfff3b2ebc3a6ba1'}}))
  const both = get_course_map(files[0],creditMap,files[2],creditCourse,undefined,'','#335577')
  assert.ok(both.metaData.layers.includes('course-credit'))
  assert.equal(Number(both.svg.match(/id="credits" font-size="([^"]+)"/)[1]),6*25.4/72)
  assert.equal(both.metaData.credits_mm.scale,1)
  const revision = both.metaData.generation.git_commit_hash
  if (revision) {
    assert.ok(both.metaData.layers.includes('layout-credit'))
    assert.ok(both.svg.includes(`id="layout-credit" fill="#666666" y="10">Layout generated by MapLayoutDesigner1 (rev. ${revision.slice(0,7)}).`))
  }
  assert.ok(both.svg.includes('id="course-credit" fill="#666666" y="7">Course generated by CourseSetter1, seed 2 (rev. 7b88c6d).'))
  const logoPath = join(dir,'logo.png')
  const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='
  writeFileSync(logoPath,Buffer.from(png,'base64'))
  const branded = previewCourseMap(...files,logoPath)
  assert.equal(branded.metaData.course_name,'')
  const name = 'Course of the day 2026-12-16'
  const named = previewCourseMap(...files,logoPath,name)
  assert.equal(named.metaData.course_name,name)
  assert.equal(named.metaData.course_length_m,Math.hypot(100,50))
  assert.match(named.svg,/id="course-info" fill="#A626FF"/)
  assert.match(named.svg,/id="course-info"[^>]*text-anchor="start"/)
  const [,size,top] = named.svg.match(/id="course-info"[^>]*font-size="([^"]+)"[^>]*translate\(\S+ ([^)]+)\)/)
  assert.equal(Number(size),13*25.4/72)
  const panel = named.metaData.game_info_mm
  assert.ok(Number(top)>panel.y+panel.height)
  assert.ok(named.svg.includes('>'+name+'</text>'))
  assert.ok(named.svg.includes('>Course length: 112 m</text>'))
  assert.ok(named.metaData.layers.includes('segment-guides'))
  assert.ok(branded.metaData.layers.includes('game-info'))
  assert.equal(branded.metaData.game_info_mm.width,60)
  assert.doesNotMatch(branded.svg.split('id="game-info"')[1].split('</g>')[0],/<rect/)
  assert.ok(branded.svg.includes('Lost &amp; Found. It depicts'))
  assert.ok(branded.svg.includes('information, visit www.lostandfound.???.'))
  assert.doesNotMatch(branded.svg.split('id="game-info"')[1].split('</g>')[0],/font-weight="bold"/)
  const logo = branded.metaData.logo_mm
  const automatic = get_course_map(...files,logoPath,name,'#335577')
  assert.equal(automatic.metaData.course_name,name)
  assert.equal(automatic.metaData.map_layout_color,'#335577')
  assert.deepEqual(automatic.metaData.logo_mm,automatic.metaData.layout_boxes_mm.logo)
  assert.ok(automatic.metaData.layout_configuration.feasible)
  assert.ok(!automatic.metaData.layers.includes('segment-guides'))
  assert.deepEqual(layoutDefaults,{marginMetres:42,courseLayoutMargin:400})
  assert.throws(()=>get_course_map(...files,{preview:true}),/logo path/)
  assert.throws(()=>get_course_map(...files,logoPath,{preview:true}),/courseName/)
  assert.throws(()=>get_course_map(...files,logoPath,name,{marginMetres:100}),/mapLayoutColor/)
  assert.ok(branded.metaData.layers.includes('logo'))
  assert.ok(branded.svg.includes('href="data:image/png;base64,'+png+'"'))
  assert.match(branded.svg,/id="segment-guides"/)
  assert.equal(logo.width,logo.height)
  assert.ok(logo.width > 0 && logo.width <= 50)
  assert.ok(logo.x >= 4.2 && logo.x+logo.width <= 210)
  assert.ok(logo.y >= 4.2 && logo.y+logo.height <= 148.5)
  assert.throws(()=>get_course_map(...files,files[0]),/PNG logo/)
  assert.doesNotMatch(get_course_map(...files).svg, /segment-guides/)
  assert.ok(pair.includes('id="segment-guides" clip-path="url(#layout-clip)"'))
  const dividers = [...pair.matchAll(/id="G[89]" transform="translate\(([\d.]+) 0\)"/g)]
  assert.equal(dividers.length,2)
  const [g8,g9] = dividers.map(m=>Number(m[1]))
  assert.ok(Math.abs((g8-4.2)-(210-g9))<1e-6)
  assert.equal(g8,17.2)
  assert.equal(g9,197)
  for (const [width,outer] of [[999,0],[1000,0],[1001,0.5],[1200,100],[1259,129.5],[1260,130],[1261,130]]) {
    renderInfo({...rect,right:rect.left+42+width})
    const preview = previewCourseMap(...files).svg
    assert.ok(preview.includes(`data-default-width="${outer}"`),`Layout width ${width} m`)
    const [,ink,x,scale] = preview.match(/data-ink-width="([^"]+)" transform="translate\((\S+) [^)]+\) scale\(([^)]+)\)/)
    assert.ok(Math.abs(Number(x)-(4.2+outer/10))<1e-6)
    assert.ok(Math.abs(ink*scale-(width-2*outer)/10)<1e-6)
  }
  renderInfo(rect)
  assert.deepEqual(previewCourseMap(...files).metaData.layout_area_m,
    {left:-2058,right:0,top:1443,bottom:0})
  const corner = {x:150,y:-100,radius:200}
  renderInfo({left:150,right:2100,top:-100,bottom:-1485,roundedCorner:corner})
  const adjusted = previewCourseMap(...files,undefined,'',100)
  assert.deepEqual(adjusted.metaData.layout_area_m,
    {left:150,right:2000,top:-100,bottom:-1385,roundedCorner:corner})
  assert.ok(adjusted.svg.includes('<clipPath id="layout-clip"><path d="M410 158.5'))
  assert.ok(adjusted.svg.includes('id="map-information" d="M420 158.5'))
  assert.ok(adjusted.svg.includes('data-align-top="false"'))
  const leftStrip = renderInfo({left:-2100,right:-150,top:1485,bottom:-1485})
  assert.ok(leftStrip.includes('data-align-right="false" data-align-top="true"'))
  checkArrow(leftStrip,true)
  const bottomStrip = renderInfo({left:-2100,right:2100,top:-600,bottom:-1485})
  assert.ok(bottomStrip.includes('data-align-right="false" data-align-top="false"'))
  assert.ok(bottomStrip.includes('translate(17.2 279.8)'))
  assert.match(bottomStrip,/data-side-arrow="true"[^>]*data-bottom-corner="true"/)
  for (const [top,bottom] of [[-100,-1485],[1485,0],[1485,-1485]]) {
    const svg = renderInfo({left:150,right:2100,top,bottom})
    const [,ink,x,scale] = svg.match(/data-align-right="true"[^>]*data-ink-width="([^"]+)" transform="translate\((\S+) [^)]+\) scale\(([^)]+)\)/)
    assert.ok(Math.abs(Number(x)+ink*scale-(420-4.2-13))<1e-6)
    assert.ok(svg.includes('id="ruler" transform="translate('+x+' '))
    checkArrow(svg,false,top===-100)
  }
  renderInfo({left:-2100,right:2100,top:1485,bottom:800})
  checkArrow(previewCourseMap(...files).svg,true)
  assert.ok(previewCourseMap(...files).svg.includes('data-align-right="false"'))
  assert.deepEqual(previewCourseMap(...files).metaData.layout_area_m,
    {left:-2058,right:2058,top:1443,bottom:800})
  renderInfo(rect)
  assert.doesNotMatch(pair,/id="G[4567]"|horizontal-guides/)
  for (const svg of [pair,renderInfo(rect)]) {
    checkArrow(svg,true)
    assert.ok(svg.includes('<title>Boulder Forest 127</title>'))
    const title = svg.match(/id="map-title" fill="currentColor" data-max-width="125" data-ink-height="([^"]+)" data-align-right="false" data-align-top="true" data-ink-width="([^"]+)" transform="translate\(17\.2 ([^)]+)\) scale\(([^)]+)\)"/)
    assert.ok(title)
    const [,height,width,bottom,scale] = title
    assert.ok(Math.abs(bottom-height*scale-4.2-13)<1e-6)
    const inkWidth = width*scale
    assert.ok(Math.abs(inkWidth-125)<1e-6)
    const ruler = svg.split('<g id="ruler"')[1].split('</g></g>')[0]
    const baseline = Number(ruler.match(/translate\(\S+ ([^)]+)\)/)[1])
    assert.ok(Math.abs(baseline-6.5-0.32/2-Number(bottom)-13)<1e-6)
    const segments = [...ruler.matchAll(/<rect x="([^"]+)" y="-6.5" width="10" height="1.9" fill="([^"]+)"/g)]
    assert.equal(segments.length,10)
    segments.forEach(([,x,color],i)=>{
      assert.equal(Number(x),i*10)
      assert.equal(color,i%2 ? 'white' : 'currentColor')
    })
    const labels = [...ruler.matchAll(/<text [^>]*>([^<]+)<\/text>/g)]
    assert.deepEqual(labels.map(match=>match[1]),['0','100','200','300','400','500 m','1 km'])
    assert.equal(ruler.match(/ V-3.1"/g).length,11)
    assert.ok(ruler.includes('<text x="50" y="0">500 m</text>'))
    assert.ok(ruler.includes('<text x="100" y="0">1 km</text>'))
  }
  assert.doesNotMatch(renderInfo(rect), /horizontal-guides/)
  const custom = get_course_map(...files,undefined,'','#335577')
  assert.equal(custom.metaData.map_layout_color,'#335577')
  assert.equal(custom.svg,get_course_map(...files).svg.replaceAll('#dd5400','#335577'))
  assert.throws(()=>get_course_map(...files,undefined,'','invalid'),/mapLayoutColor/)
  renderInfo({...rect,right:-1058})
  assert.match(previewCourseMap(...files).svg,/id="ruler"/)
  checkArrow(previewCourseMap(...files).svg,true)
  renderInfo({...rect,right:-1059})
  const small = previewCourseMap(...files).svg
  assert.match(small,/id="segment-guides"/)
  assert.doesNotMatch(small,/id="horizontal-guides"/)
  assert.doesNotMatch(small,/id="ruler"/)
  assert.doesNotMatch(small,/id="north-arrow"/)
  renderInfo(rect)
  assert.match(previewCourseMap(...files).svg,
    /id="map-information-label" x="105" y="148.5"[^>]*>G2<\/text>/)
  assert.match(previewCourseMap(...files).svg,
    /id="excluded-boulders" fill="#e02020"><circle cx="210" cy="148.5"/)
  assert.match(renderInfo({...rect,roundedCorner:{x:0,y:0,radius:200}}), /cx="210" cy="148.5"/)
  for (const [x,y,arc] of [
    [0,0,'H190 A20 20 0 0 0 210 128.5'],
    [-2100,0,'H20 A20 20 0 0 1 0 128.5'],
    [0,1485,'H190 A20 20 0 0 1 210 20'],
    [-2100,1485,'H20 A20 20 0 0 0 0 20']
  ]) {
    assert.ok(renderInfo({...rect,roundedCorner:{x,y,radius:200}}).includes(arc))
  }
  writeFileSync(files[2],'x,y\n-100,0\n0,0\n200,0\n200,100\n')
  const labels = get_course_map(...files).svg
  assert.ok(labels.includes('aria-label="1" transform="translate(0 -10.8)"'))
  assert.ok(labels.includes('aria-label="2" transform="translate(7.637 7.637)"'))
  writeFileSync(files[2],'x,y\n1,\n')
  assert.throws(()=>get_course_map(...files),/Invalid coordinates/)
  writeFileSync(files[3],JSON.stringify({map_id:'b',course_seed:2}))
  assert.throws(()=>get_course_map(...files),/map_id/)
})
test('full-width strip puts credits 5 mm inside the left frame', () => {
  const area = {left:17.2,right:279.8,top:9,bottom:80,centerX:148.5,frameLeft:4.2}
  const {credit,info,logo} = placeDetails(3,64,3,area,{left:17.2,right:142.2,baseline:49})
  assert.ok(Math.abs(credit.x-9.2)<1e-6)
  assert.ok(credit.x+64 < info.x && info.x+info.width < logo.x)
})
test('wide top strip places credits beside the arrow and information below the ruler', () => {
  const area = {left:17.2,right:279.8,top:9.2,bottom:80,centerX:148.5,atTop:true}
  const stack = {left:17.2,right:142.2,baseline:49}
  const arrow = {left:155,right:169,bottom:45}
  const {credit,info,logo} = placeDetails(3,64,3,area,stack,arrow)
  assert.equal(credit.x,174)
  assert.equal(credit.y,area.top)
  assert.equal(info.x,area.left)
  assert.equal(info.y,54)
  assert.equal(logo.y,info.y)
  assert.ok(logo.x>info.x+info.width)
})
test('wide upper-right layouts mirror the full-width top arrangement', () => {
  const area = {left:100,right:403,top:9,bottom:118,centerX:210,atTop:true}
  const stack = {left:278,right:403,baseline:49}
  const arrow = {left:251,right:265,bottom:45}
  const {credit,info,logo} = placeDetails(3,64,3,area,stack,arrow)
  assert.equal(credit.x+64,arrow.left-5)
  assert.equal(credit.y,area.top)
  assert.equal(info.x+info.width,area.right)
  assert.equal(logo.y,stack.baseline+5)
  assert.equal(logo.x+logo.width+5,info.x)
})
test('wide lower-right corners put credits left of the arrow and logo before the explanation', () => {
  const area = {left:139,right:403,top:224,bottom:291,centerX:210,bottomCorner:{split:true,titleBottom:280}}
  const stack = {left:278,right:403,baseline:254}
  const arrow = {left:248,right:265,bottom:280}
  const {credit,info,logo} = placeDetails(3,64,3,area,stack,arrow)
  assert.equal(credit.x+64,arrow.left-5)
  assert.ok(arrow.right<logo.x && logo.x+logo.width<info.x)
  assert.ok(info.y+info.height<stack.baseline)
})
test('short lower-left corners stack credits beneath the game information', () => {
  const area = {left:17,right:127,top:350,bottom:414,frameLeft:4,frameRight:140,
    bottomCorner:{right:false,shift:-15}}
  const {logo,info,credit} = placeDetails(3,64,3,area,{right:127},{left:110})
  assert.equal(credit.x,info.x)
  assert.equal(credit.y,info.y+info.height+2)
  assert.ok(logo.y+logo.height<info.y)
})
test('mirrored top strip keeps credits beside the arrow even beyond the left guide', () => {
  const area = {left:92,right:280,top:9,bottom:84,centerX:148.5,atTop:true}
  const stack = {left:155,right:280,baseline:49}
  const arrow = {left:128,right:142,bottom:45}
  const {credit,info,logo,overflow} = placeDetails(3,64,3,area,stack,arrow)
  assert.equal(credit.x+64,arrow.left-5)
  assert.equal(credit.y,area.top)
  assert.equal(info.x+info.width,area.right)
  assert.equal(logo.y,stack.baseline+5)
  assert.equal(logo.x+logo.width+5,info.x)
  assert.ok(overflow)
})
test('wide upper-left corners use the full-width top arrangement when credits fit', () => {
  const area = {left:17,right:299,top:9,bottom:104,centerX:210,atTop:true}
  const stack = {left:17,right:142,baseline:49}
  const arrow = {left:155,right:169,bottom:45}
  const {credit,info,logo} = placeDetails(3,64,3,area,stack,arrow)
  assert.equal(credit.x,arrow.right+5)
  assert.equal(credit.y,area.top)
  assert.equal(info.x,area.left)
  assert.equal(info.y,stack.baseline+5)
  assert.equal(logo.x,info.x+info.width+5)
  assert.equal(logo.y,info.y)
})
test('wide upper-left corners keep credits beside the arrow beyond G9', () => {
  const area = {left:17.2,right:226.684,top:9.2,bottom:91,centerX:210,atTop:true}
  const stack = {left:17.2,right:142.2,baseline:49.44}
  const arrow = {left:155.2,right:169.12,bottom:45}
  const {credit,info,logo,overflow} = placeDetails(3,63.82,3,area,stack,arrow)
  assert.equal(credit.x,arrow.right+5)
  assert.equal(credit.y,area.top)
  assert.ok(credit.x+63.82>area.right && overflow)
  assert.equal(info.x,area.left)
  assert.equal(info.y,stack.baseline+5)
  assert.equal(logo.y,info.y)
})
test('full layout ratio selects a wide arrangement even when the inset ratio is below two', () => {
  const area = {left:17.2,right:243.32,top:9.2,bottom:122.59,centerX:210,atTop:true,
    aspectRatio:2521.24/1216.55}
  const stack = {left:17.2,right:142.2,baseline:49.44}
  const arrow = {left:155.2,right:169.12,bottom:45}
  assert.ok(area.right-area.left < 2*(area.bottom-area.top))
  const {mode,credit,info} = placeDetails(3,64,3,area,stack,arrow)
  assert.equal(mode,'row')
  assert.equal(credit.x,arrow.right+5)
  assert.equal(info.y,stack.baseline+5)
})
