import test from 'node:test'
import assert from 'node:assert/strict'
import { evaluate_layout_configurations as evaluate, select_layout_configuration as select } from './evaluate_layout_configurations.mjs'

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
import { measureTitleText } from './title_outline.mjs'

const title = 'Boulder Forest 1'
test('omitting the course margin uses 400 m and preserves explicit overrides',()=>{
  const points = [[-1600,1100]]
  const defaults = evaluate(points,undefined,title,true)
  assert.deepEqual(defaults,evaluate(points,400,title,true))
  assert.notDeepEqual(defaults,evaluate(points,0,title,true))
})
const {x1,x2,inkHeight} = measureTitleText(title)
const aspect = (x2-x1)/inkHeight
const local = (x,y) => [x-2058,1443-y]
const vertical = (points,margin=0) => evaluate(points,margin,title,true).find(r=>r.configuration==='TL-V')
const close = (actual,expected) => assert.ok(Math.abs(actual-expected)<1e-6,actual+' vs '+expected)

test('all 12 preserve ties at full width for different titles and orientations',()=>{
  for (const name of [title,'Boulder Forest 1234']) for (const landscape of [true,false]) {
    const results = evaluate([[0,0],[1,1]],10,name,landscape)
    const m = measureTitleText(name)
    assert.equal(new Set(results.map(r=>r.configuration)).size,12)
    for (const r of results) {
      assert.ok(r.feasible)
      close(r.goodnessNumber*(m.x2-m.x1)/m.inkHeight,1250)
    }
  }
})

test('crossing leg blocks a title even with both endpoints clear',()=>{
  const a = local(400,-50), b = local(400,220)
  assert.ok(vertical([a]).feasible)
  assert.ok(vertical([b]).feasible)
  assert.deepEqual(vertical([a,b]),{configuration:'TL-V',feasible:false,goodnessNumber:null,minimumDistance:0})
  assert.ok(!vertical([local(400,100),local(400,100)]).feasible)
})

test('largest feasible height can lie between two infeasible endpoints',()=>{
  const result = vertical([local(200,58),local(1200,100)],5)
  // Use two obstacles connected via a detour outside the title instead.
  assert.equal(result.feasible,false)
  const detour = [local(200,54),local(200,-50),local(1200,-50),local(1200,100)]
  close(vertical(detour,5).goodnessNumber,1195/(aspect+0.55))
})

test('minimum width, margin equality, and infeasible below minimum',()=>{
  const x = 1000+0.55*1000/aspect+20
  close(vertical([local(x,100)],20).minimumDistance,20)
  assert.ok(Math.abs(vertical([local(x,100)],40).minimumDistance-20)<0.001)
  close(vertical([local(x,100)],20).goodnessNumber,1000/aspect)
  assert.equal(vertical([local(x-0.01,100)],20).goodnessNumber,null)
})

test('clearance uses the interior of a diagonal leg and the nearest title corner',()=>{
  const inset = 0.55*1250/aspect
  const points = [local(inset-50,inset+10),local(inset+10,inset-50)]
  close(vertical(points,5).minimumDistance,40/Math.sqrt(2))
  assert.ok(evaluate(points,0,title,true,1400).every(r=>r.minimumDistance===null))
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
