import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { get_map_section } from './get_map_section.mjs'

test('four exported files use the same transform and map ID', t => {
  const dir = mkdtempSync(join(tmpdir(),'layout-'))
  t.after(()=>rmSync(dir,{recursive:true}))
  const files = ['boulders.csv','boulders_metadata.json','course_points.csv','course_points_metadata.json'].map(n=>join(dir,n))
  const csv = 'x,y\r\n10,20\r\n20,30\r\n'
  const bounds = {shape:'circle',center_x:10,center_y:20,radius:95}
  writeFileSync(files[0],csv)
  writeFileSync(files[1],JSON.stringify({map_id:'a',bounds}))
  writeFileSync(files[2],csv)
  writeFileSync(files[3],JSON.stringify({map_id:'a',course_seed:2}))
  const {svg,metaData} = get_map_section(...files)
  assert.deepEqual(metaData.course_points_mm,[[105,151],[115,141]])
  assert.match(svg,/cx="115" cy="141"/)
  assert.match(svg,/translate\(115 141\)/)
  writeFileSync(files[2],'x,y\n1,\n')
  assert.throws(()=>get_map_section(...files),/Invalid coordinates/)
  writeFileSync(files[3],JSON.stringify({map_id:'b',course_seed:2}))
  assert.throws(()=>get_map_section(...files),/map_id/)
})
