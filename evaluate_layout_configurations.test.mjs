import test from 'node:test'
import assert from 'node:assert/strict'
import { evaluate_layout_configurations as evaluate, parametersForTitle, fittedRemovalArea, polygonClearance } from './evaluate_layout_configurations.mjs'
import { select_layout_configuration as select, cornerPolygon } from './layout_geometry.mjs'

test('selection prioritizes height, then clearance, then evaluation order',()=>{
  const tall = {configuration:'TL-I',feasible:true,goodnessNumber:120,minimumDistance:400}
  const short = {...tall,configuration:'BR-V',goodnessNumber:119,minimumDistance:800}
  const clear = {...tall,configuration:'BL-H',minimumDistance:500}
  const blocked = {...tall,feasible:false,goodnessNumber:null}
  assert.equal(select([short,tall]),tall)
  assert.equal(select([tall,clear,short]),clear)
  assert.equal(select([clear,{...clear,configuration:'TR-H'}]),clear)
  assert.equal(select([blocked]),null)
})

const title = 'Boulder Forest 1'
test('omitting the course margin uses 400 m and preserves explicit overrides',()=>{
  const points = [[-600,1343]]
  const defaults = evaluate(points,undefined,title,true)
  assert.deepEqual(defaults,evaluate(points,400,title,true))
  assert.notDeepEqual(defaults,evaluate(points,0,title,true))
})
const {aspect} = parametersForTitle(title)
const local = (x,y) => [x-2058,1443-y]
const vertical = (points,margin=0) => evaluate(points,margin,title,true).find(r=>r.configuration==='TL-V')
const close = (actual,expected) => assert.ok(Math.abs(actual-expected)<1e-6,actual+' vs '+expected)

test('all 12 preserve ties at full width for different titles and orientations',()=>{
  for (const name of [title,'Boulder Forest 1234']) for (const landscape of [true,false]) {
    const results = evaluate([[0,0],[1,1]],10,name,landscape)
    const m = parametersForTitle(name)
    assert.equal(new Set(results.map(r=>r.configuration)).size,12)
    for (const r of results) {
      assert.ok(r.feasible)
      close(r.goodnessNumber*m.aspect,1250)
    }
  }
})

test('crossing leg blocks a title even with both endpoints clear',()=>{
  const a = local(400,-100), b = local(400,1250)
  assert.ok(vertical([a]).feasible)
  assert.ok(vertical([b]).feasible)
  assert.deepEqual(vertical([a,b]),{configuration:'TL-V',feasible:false,goodnessNumber:null,minimumDistance:0})
  assert.ok(!vertical([local(400,100),local(400,100)]).feasible)
})

test('empty gaps inside the layout polygon are reserved',()=>{
  // Between G3 and the title, outside every component at every height.
  assert.equal(vertical([local(200,20)]).feasible,false)
  // The ruler label reaches 35 m beyond the right edge of the title.
  close(vertical([local(1200,100)],5).goodnessNumber,1160/(aspect+0.55+0.57))
})

test('minimum width, margin equality, and infeasible below minimum',()=>{
  const x = 1000+(0.55+0.57)*1000/aspect+35+20
  close(vertical([local(x,100)],20).minimumDistance,20)
  close(vertical([local(x,100)],40).minimumDistance,20)
  close(vertical([local(x,100)],20).goodnessNumber,1000/aspect)
  assert.equal(vertical([local(x-0.01,100)],20).goodnessNumber,null)
})

test('all corners measure clearance from their disposition-specific buffer',()=>{
  const points = [[-1858,1643],[1858,1643],[1858,-1643],[-1858,-1643]]
  for (const [i,corner] of ['TL','TR','BR','BL'].entries()) {
    const results = evaluate([points[i]],10,title,true)
    for (const [mode,factor] of Object.entries({V:0.57,H:0.39,I:0.36})) {
      const result = results.find(r=>r.configuration===corner+'-'+mode)
      close(result.goodnessNumber,1250/aspect)
      close(result.minimumDistance,200-factor*result.goodnessNumber)
    }
  }
  // Outside the polygon but inside the buffer even at minimum H.
  const blocked = vertical([local(200,-20)],0)
  assert.equal(blocked.feasible,false)
  assert.equal(blocked.minimumDistance,0)
})

test('diagonal leaves the cut triangle available and blocks crossing legs',()=>{
  const polygon = cornerPolygon([[1,1,100,40],[1,1,40,100]])
  close(polygonClearance([[90,90]],polygon),40/Math.sqrt(2))
  close(polygonClearance([[80,80],[90,90]],polygon),20/Math.sqrt(2))
  close(polygonClearance([[70,70]],polygon),0)
  assert.ok(polygonClearance([[110,0],[0,110]],polygon)<0)
  assert.ok(polygonClearance([[5,5],[5,5]],polygon)<0)
  close(polygonClearance([[-50,10],[10,-50]],polygon),40/Math.sqrt(2))
  const rectangle = cornerPolygon([[1,1,100,100]])
  close(polygonClearance([[103,104]],rectangle),5)
  assert.ok(evaluate([[0,0]],0,title,true,1400).every(r=>r.minimumDistance===null))
})

test('G3 inset and orientation change the coordinates without rotating the points',()=>{
  const points = [local(200,100)]
  assert.ok(!vertical(points).feasible)
  for (const args of [[false,42],[true,200]]) {
    assert.ok(evaluate(points,0,title,...args).find(r=>r.configuration==='TL-V').feasible)
  }
  assert.ok(evaluate([[0,0]],0,title,true,1400).every(r=>!r.feasible))
})

test('invalid inputs are rejected',()=>{
  for (const args of [[[],1,title,true],[[[0,NaN]],1,title,true],[[[0,0]],-1,title,true],
    [[[0,0]],1,'',true],[[[0,0]],1,title,1],[[[0,0]],1,title,true,24]]) {
    assert.throws(()=>evaluate(...args))
  }
})

import saved from './layout_configuration_parameters.json' with {type:'json'}

test('the fitted area switches branches at HLim',()=>{
  const group = saved.groups[103]
  const fits = parametersForTitle('Boulder Forest 973').configurations['BR-V']
  assert.deepEqual(fits,group.configurations['BR-V'])
  for (const [i,key] of ['W','D','A','B','R'].entries()) {
    const {a1,b1,HLim,a2,b2} = fits[key]
    if (HLim===99999999) continue
    for (const h of [HLim-1e-10,HLim]) {
      const {polygon:p,radius} = fittedRemovalArea(fits,h)
      const w = p[1][0], d = p[4][1]
      close([w,d,w-p[3][0],d-p[2][1],radius][i],h<HLim ? a1*h+b1 : a2*h+b2)
    }
  }
})

test('only canonical Boulder Forest titles from 1 to 9999 are accepted',()=>{
  const run = name=>evaluate([[0,0]],400,name,true)
  assert.equal(run('Boulder Forest 9999').length,12)
  for (const name of [null,1,'Other title','boulder Forest 1','Boulder Forest1'])
    assert.throws(()=>run(name),TypeError)
  for (const suffix of ['','0','01','-1','1.5','10000','1 ','1x',' 2','1\n'])
    assert.throws(()=>run('Boulder Forest '+suffix),RangeError)
})

test('reported distances use saved geometry',()=>{
  const {configurations:fits} = parametersForTitle(title)
  const point = [1800,1200]
  for (const result of evaluate([local(...point)],0,title,true)) {
    if (!result.configuration.startsWith('TL-')) continue
    const {polygon,radius} = fittedRemovalArea(fits[result.configuration],1250/aspect)
    close(result.minimumDistance,polygonClearance([point],polygon)-radius)
  }
})
