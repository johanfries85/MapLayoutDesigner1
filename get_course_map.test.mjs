import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { get_course_map } from './get_course_map.mjs'

test('four exported files use the same transform and map ID', t => {
  const dir = mkdtempSync(join(tmpdir(),'layout-'))
  t.after(()=>rmSync(dir,{recursive:true}))
  const files = ['boulders.csv','boulders_metadata.json','course_points.csv','course_points_metadata.json'].map(n=>join(dir,n))
  const csv = 'x,y\r\n0,0\r\n100,50\r\n'
  const bounds = {shape:'circle',center_x:10,center_y:20,radius:95}
  writeFileSync(files[0],csv+'-2500,0\r\n')
  writeFileSync(files[1],JSON.stringify({map_id:'a',bounds}))
  writeFileSync(files[2],csv)
  for (const [isPortraitOrientation,width,height,x,y] of [
    [false,420,297,220,143.5],
    [true,297,420,158.5,205]
  ]) {
    writeFileSync(files[3],JSON.stringify({map_id:'a',course_seed:2,isPortraitOrientation}))
    const {svg,metaData} = get_course_map(...files)
    assert.equal(metaData.scale_denominator,10000)
    assert.deepEqual(metaData.page_mm,{width,height})
    assert.deepEqual(metaData.center_m,[0,0])
    assert.deepEqual(metaData.course_points_mm,[[width/2,height/2],[x,y]])
    assert.ok(svg.includes(`viewBox="${width/2-255} ${height/2-255} 510 510"`))
    const outside = `cx="${width/2-250}" cy="${height/2}"`
    assert.ok(!svg.includes(outside))
    assert.ok(get_course_map(...files,{preview:true}).svg.includes(outside))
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
  assert.match(labels, /<text x="0" y="-8.64" [^>]*>1<\/text>/)
  assert.match(labels, /<text x="6.109" y="6.109" [^>]*>2<\/text>/)
  writeFileSync(files[2],'x,y\n1,\n')
  assert.throws(()=>get_course_map(...files),/Invalid coordinates/)
  writeFileSync(files[3],JSON.stringify({map_id:'b',course_seed:2}))
  assert.throws(()=>get_course_map(...files),/map_id/)
})
