import test from 'node:test'
import assert from 'node:assert/strict'
import { analyseLayoutGeometry, fitLine, fitParameter, evaluateParameter, discrepancy } from './analyse_layout_geometry.mjs'
import { boulderRemovalArea } from './evaluate_layout_configurations.mjs'

function close(a,b) {
  assert.ok(Math.abs(a-b)<1e-8,`${a} vs ${b}`)
}

test('a single line uses Infinity and zero second coefficients up to 1 m error',()=>{
  const f = fitParameter([0,1,2,3],[1,-1,-1,1])
  assert.equal(f.HLim,Infinity)
  assert.equal(f.a2,0)
  assert.equal(f.b2,0)
  close(f.max,1)
  close(evaluateParameter(123,f),0)
})

test('independent lines can jump and equality selects the second line',()=>{
  const h=[1,2,3,4,5,6]
  const y=[3,5,7,24,23,22]
  const f=fitParameter(h,y)
  close(f.HLim,3.5)
  close(evaluateParameter(3.49,f),7.98)
  close(evaluateParameter(f.HLim,f),24.5)
  close(f.max,0)
  close(f.rms,0)
  assert.equal(fitParameter(h,y,false).HLim,Infinity)
})

test('least squares includes intercept and reports residuals in metres',()=>{
  const fit = fitLine([1,2,3],[4,3,8])
  close(fit.slope,2)
  close(fit.intercept,1)
  close(fit.max,2)
  close(fit.rms,Math.sqrt(2))
})

test('boundary discrepancy includes both directions and nearest edge interiors',()=>{
  const square = [[0,0],[10,0],[10,10],[0,10]]
  const cut = [[0,0],[10,0],[10,6],[6,10],[0,10]]
  close(discrepancy(square,cut),Math.sqrt(8))
  close(discrepancy(cut,square),Math.sqrt(8))
  close(discrepancy(square,square),0)
})

test('all 12 curves and interpolated component rectangles match evaluator geometry',()=>{
  for (const seed of [1,12,123,1234]) {
    const {heights,aspect,configurations} = analyseLayoutGeometry(seed)
    assert.equal(new Set(configurations.map(c=>c.code)).size,12)
    close(heights[0]*aspect,1000)
    close(heights.at(-1)*aspect,1250)
    for (const c of configurations) {
      close(c.rows[c.worst][4],Math.max(...c.rows.map(r=>r[4])))
      for (const i of [0,127,250,500]) {
        const boxes = {}
        const {polygon,radius} = boulderRemovalArea(...c.code.split('-'),heights[i],aspect,boxes)
        const [w,d,a,b] = c.rows[i]
        close(radius,c.factor*heights[i])
        close(w,polygon[1][0])
        close(d,polygon.at(-1)[1])
        close(w-a,polygon.at(-2)[0])
        close(d-b,polygon[2][1])
        for (const [name,box] of Object.entries(boxes)) {
          for (const [key,value] of Object.entries(box)) {
            const start = c.first[name][key]
            close(value,start+(c.last[name][key]-start)*i/500)
          }
        }
      }
    }
  }
})

import parameters from './layout_configuration_parameters.json' with {type:'json'}
import { representativeSeed } from './layout_parameter_group.mjs'

test('39 title groups cover seeds 1 through 9999',()=>{
  const keys = new Set()
  for (let seed=1;seed<=9999;seed++) {
    const key = representativeSeed(seed)
    assert.equal(String(key).length,String(seed).length)
    assert.equal(key%10,seed%10)
    keys.add(String(key))
  }
  assert.deepEqual(Object.keys(parameters.groups),[...keys])
  for (const seed of [0,1.5,10000]) assert.throws(()=>representativeSeed(seed),RangeError)
})

test('saved fits reproduce the sampled removal areas within 8 m',()=>{
  for (const {aspect,configurations} of Object.values(parameters.groups)) {
    for (const corner of ['TL','TR','BL','BR']) for (const mode of ['H','I','V']) {
      const fits = configurations[corner+'-'+mode]
      for (const fit of Object.values(fits)) {
        assert.ok(Object.values(fit).every(Number.isFinite))
        if (fit.HLim===99999999) assert.deepEqual([fit.a2,fit.b2],[0,0])
      }
      for (let width=1000;width<=1250;width+=0.5) {
        const h = width/aspect
        const [w,d,a,b,r] = [...'WDABR'].map(name=>evaluateParameter(h,fits[name]))
        const {polygon,radius} = boulderRemovalArea(corner,mode,h,aspect)
        close(r,radius)
        assert.ok(discrepancy(polygon,[[0,0],[w,0],[w,d-b],[w-a,d],[0,d]])<8)
      }
    }
  }
})
