import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { render } from './layout.js'

const load = name => JSON.parse(readFileSync(new URL('./examples/'+name+'.geojson',import.meta.url)))
const map = load('map')
const course = load('course')

test('loop fits page and metadata reproduces SVG coordinates', () => {
  const {svg,layout} = render(map, course)
  assert.match(svg, />S\/F</)
  assert.ok(svg.includes('points="'+layout.points.join(' ')+'"'))
  const {origin,center,factor} = layout.projection
  layout.points.forEach(([x,y],i) => {
    assert.ok(x >= 24 && x <= 186 && y >= 47 && y <= 259)
    for (const axis of [0,1]) {
      const expected = origin[axis]+factor[axis]*(course.geometry.coordinates[i][axis]-center[axis])
      assert.ok(Math.abs([x,y][axis]-expected)<0.001)
    }
  })
})

test('north is up and titles are escaped', () => {
  const c = structuredClone(course)
  c.properties.name = 'A & <B>'
  c.geometry.coordinates = [[0,0],[0,1]]
  const {svg,layout} = render(map,c)
  assert.ok(layout.points[0][1]>layout.points[1][1])
  assert.match(svg,/A &amp; &lt;B&gt;/)
  assert.match(svg,/>S</)
  assert.match(svg,/>F</)
})

test('invalid inputs fail clearly', () => {
  const c = structuredClone(course)
  c.geometry.coordinates = [[0,0],[0,0]]
  assert.throws(()=>render(map,c),/extent/)
  c.geometry.coordinates[1] = [0,95]
  assert.throws(()=>render(map,c),/latitude/)
  assert.throws(()=>render({...map,features:[{}]},course),/kind/)
})
