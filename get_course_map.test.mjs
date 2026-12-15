import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { get_course_map } from './get_course_map.mjs'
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
    const edge = width*5-75
    writeFileSync(files[0],csv+`-2500,0\n${edge},0\n${edge+1},0\n0,${height*5-74}\n`)
    writeFileSync(files[3],JSON.stringify({map_id:'a',course_seed:2,isPortraitOrientation}))
    const {svg,metaData} = get_course_map(...files)
    assert.equal(metaData.scale_denominator,10000)
    assert.deepEqual(metaData.page_mm,{width,height})
    assert.deepEqual(metaData.center_m,[0,0])
    assert.deepEqual(metaData.course_points_mm,[[width/2,height/2],[x,y]])
    assert.ok(svg.includes(`viewBox="${width/2-255} ${height/2-255} 510 510"`))
    const outside = `cx="${width/2-250}" cy="${height/2}"`
    assert.ok(!svg.includes(outside))
    const preview = get_course_map(...files,{preview:true}).svg
    const frame = `<rect id="frame" x="6.25" y="6.25" width="${width-12.5}" height="${height-12.5}" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round"/>`
    assert.ok(svg.includes('color="#dd5400"'))
    assert.ok(svg.includes(frame))
    assert.ok(preview.includes(frame))
    assert.ok(preview.includes(outside))
    assert.ok(svg.includes(`cx="${width-7.5}" cy="${height/2}"`))
    const red = preview.split('id="excluded-boulders"')[1].split('</g>')[0]
    for (const margin of [`cx="${width-7.4}" cy="${height/2}"`,`cx="${width/2}" cy="7.4"`]) {
      assert.ok(!svg.includes(margin))
      assert.ok(red.includes(margin))
    }
    assert.match(preview, /id="a3-label"[^>]*>G1<\/text>/)
    assert.ok(preview.includes(`id="a3-inset" x="7.5" y="7.5" width="${width-15}" height="${height-15}" fill="none"`))
    assert.match(preview, /id="a3-inset-label"[^>]*>G3<\/text>/)
    assert.doesNotMatch(svg, /a3-inset/)
    assert.doesNotMatch(preview, /id="map-information-label"/)
    assert.doesNotMatch(preview, /id="vertical-guides"/)
    assert.ok(svg.includes(`<rect id="a3" width="${width}" height="${height}" fill="none"`))
    assert.ok(svg.includes(`cx="${x}" cy="${y}"`))
    assert.ok(svg.includes(`translate(${x} ${y})`))
    assert.doesNotMatch(svg,/id="map-information"/)
  }
  const rect = {left:-2100,right:0,top:1485,bottom:0}
  function renderInfo(selectedMapInformationRectangle) {
    writeFileSync(files[3],JSON.stringify({map_id:'a',course_seed:2,isPortraitOrientation:false,selectedMapInformationRectangle}))
    return get_course_map(...files).svg
  }
  assert.match(renderInfo(rect), /id="map-information" d="M0 0 H210 V148.5 H0 Z" fill="none"/)
  assert.doesNotMatch(renderInfo(rect), /cx="210" cy="148.5"/)
  assert.doesNotMatch(renderInfo(rect), /-label"/)
  assert.doesNotMatch(renderInfo(rect), /vertical-guides/)
  const pair = get_course_map(...files,{preview:true}).svg
  assert.match(pair,/clip-path="url\(#g2-clip\)" data-travel="110"/)
  assert.match(pair,/id="G4" transform="translate\(55 0\)">\s*<line x1="0" x2="0"/)
  assert.match(pair,/id="G5" transform="translate\(55 0\)">\s*<line x1="100" x2="100"/)
  assert.match(pair,/id="G6" transform="translate\(55 49.5\)">\s*<line x1="0" x2="100" y1="0" y2="0"/)
  assert.match(pair,/id="G7" transform="translate\(55 99\)">\s*<line x1="0" x2="100" y1="0" y2="0"/)
  for (const svg of [pair,renderInfo(rect)]) {
    assert.ok(svg.includes('<title>Boulder Forest 127</title>'))
    const title = svg.match(/id="map-title" fill="currentColor" data-ink-width="([^"]+)" transform="translate\(55 49.5\) scale\(([^)]+)\)"/)
    assert.ok(title)
    assert.ok(Math.abs(Number(title[1])*Number(title[2])-100)<1e-6)
    const ruler = svg.split('<g id="ruler"')[1].split('</g></g>')[0]
    assert.ok(ruler.startsWith(' transform="translate(55 99)"'))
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
  const custom = get_course_map(...files,{mapLayoutColor:'#335577'})
  assert.equal(custom.metaData.map_layout_color,'#335577')
  assert.equal(custom.svg,renderInfo(rect).replaceAll('#dd5400','#335577'))
  assert.throws(()=>get_course_map(...files,{mapLayoutColor:'invalid'}),/mapLayoutColor/)
  renderInfo({...rect,right:-1100})
  assert.match(get_course_map(...files,{preview:true}).svg,/data-travel="0"/)
  renderInfo({...rect,right:-1101})
  assert.doesNotMatch(get_course_map(...files,{preview:true}).svg,/vertical-guides|horizontal-guides|id="ruler"/)
  renderInfo(rect)
  assert.match(get_course_map(...files,{preview:true}).svg,
    /id="map-information-label" x="105" y="148.5"[^>]*>G2<\/text>/)
  assert.match(get_course_map(...files,{preview:true}).svg,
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
  assert.ok(labels.includes('aria-label="1" transform="translate(0 -8.64)"'))
  assert.ok(labels.includes('aria-label="2" transform="translate(6.109 6.109)"'))
  writeFileSync(files[2],'x,y\n1,\n')
  assert.throws(()=>get_course_map(...files),/Invalid coordinates/)
  writeFileSync(files[3],JSON.stringify({map_id:'b',course_seed:2}))
  assert.throws(()=>get_course_map(...files),/map_id/)
})
