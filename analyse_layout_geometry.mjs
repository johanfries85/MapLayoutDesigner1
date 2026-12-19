import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { titleOutline } from './title_outline.mjs'
import { boulderRemovalArea } from './layout_geometry.mjs'
import { polygonClearance } from './evaluate_layout_configurations.mjs'

export function fitLine(xs,ys) {
  const mean = values => values.reduce((a,b)=>a+b,0)/values.length
  const x = mean(xs), y = mean(ys)
  const slope = xs.reduce((sum,h,i)=>sum+(h-x)*(ys[i]-y),0) /
    xs.reduce((sum,h)=>sum+(h-x)**2,0)
  const intercept = y-slope*x
  const errors = ys.map((v,i)=>Math.abs(v-slope*xs[i]-intercept))
  return {slope,intercept,max:Math.max(...errors),rms:Math.sqrt(mean(errors.map(e=>e*e)))}
}

// Least-squares residual sum for every prefix, using centered running sums.
// Reversing the inputs gives the suffix costs for the second line.
function prefixCosts(xs,ys) {
  let x=0,y=0,xx=0,xy=0,yy=0
  const cost=[0]
  for (let i=0;i<xs.length;i++) {
    const dx=xs[i]-x, dy=ys[i]-y
    x+=dx/(i+1)
    y+=dy/(i+1)
    xx+=dx*(xs[i]-x)
    xy+=dx*(ys[i]-y)
    yy+=dy*(ys[i]-y)
    cost.push(xx ? Math.max(0,yy-xy*xy/xx) : 0)
  }
  return cost
}

import { evaluateParameter } from './evaluate_layout_configurations.mjs'
export { evaluateParameter }

export function fitParameter(xs,ys,piecewise=true) {
  const line=fitLine(xs,ys)
  const n=xs.length
  if (!piecewise || line.max<=1 || n<4) {
    return {a1:line.slope,b1:line.intercept,HLim:Infinity,a2:0,b2:0,max:line.max,rms:line.rms}
  }
  const left=prefixCosts(xs,ys)
  const right=prefixCosts(xs.slice().reverse(),ys.slice().reverse())
  let split=2
  for (let i=3;i<=n-2;i++) {
    if (left[i]+right[n-i]<left[split]+right[n-split]) split=i
  }
  const first=fitLine(xs.slice(0,split),ys.slice(0,split))
  const second=fitLine(xs.slice(split),ys.slice(split))
  return {a1:first.slope,b1:first.intercept,HLim:(xs[split-1]+xs[split])/2,
    a2:second.slope,b2:second.intercept,max:Math.max(first.max,second.max),
    rms:Math.sqrt((split*first.rms**2+(n-split)*second.rms**2)/n)}
}

// For convex polygons the maximum distance to the other set occurs at a
// vertex. Adding the same disk to both adds R to both support functions,
// so the symmetric Hausdorff distance also applies to the buffered shapes.
export function discrepancy(a,b) {
  function directed(source,target) {
    return Math.max(0,...source.map(p=>polygonClearance([p],target)))
  }
  return Math.max(directed(a,b),directed(b,a))
}

function analyseCorner(code,heights,aspect,piecewise) {
  const [corner,mode] = code.split('-')
  const first = {}, last = {}
  const samples = heights.map((h,i)=>{
    const boxes = i===0 ? first : i===heights.length-1 ? last : undefined
    const {polygon,radius} = boulderRemovalArea(corner,mode,h,aspect,boxes)
    const w = polygon[1][0], d = polygon.at(-1)[1]
    const a = w-polygon.at(-2)[0], b = d-polygon[2][1]
    return {polygon,radius,values:[w,d,a,b]}
  })
  const fits = [0,1,2,3].map(k=>fitParameter(heights,samples.map(s=>s.values[k]),piecewise))
  const factor=samples[0].radius/heights[0]
  fits.push({a1:factor,b1:0,HLim:Infinity,a2:0,b2:0,max:0,rms:0})
  let worst = 0, maximum = -1
  const rows = samples.map(({polygon,values},i)=>{
    const [w,d,a,b] = fits.map(f=>evaluateParameter(heights[i],f))
    const error = discrepancy(polygon,[[0,0],[w,0],[w,d-b],[w-a,d],[0,d]])
    if (error>maximum) {
      worst = i
      maximum = error
    }
    return [...values,error]
  })
  return {code,first,last,fits,rows,worst,factor}
}

export function analyseLayoutGeometry(seed,piecewise=true) {
  if (!Number.isSafeInteger(seed) || seed<1 || seed>4294967295) throw Error('Invalid map seed')
  const {title,x1,x2,inkHeight} = titleOutline(seed)
  const aspect = (x2-x1)/inkHeight
  const heights = Array.from({length:501},(_,i)=>(1000+i/2)/aspect)
  const configurations = ['TL','TR','BL','BR'].flatMap(corner=>
    ['H','I','V'].map(mode=>analyseCorner(corner+'-'+mode,heights,aspect,piecewise)))
  return {title,aspect,heights,configurations}
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url) {
  const origin = 'http://127.0.0.1:4178'
  const server = createServer((req,res)=>{
    const url = new URL(req.url,origin)
    res.setHeader('Cache-Control','no-store')
    if (url.pathname==='/') {
      res.setHeader('Content-Type','text/html; charset=utf-8')
      return res.end(readFileSync(new URL('./analyse_layout_geometry.html',import.meta.url)))
    }
    if (url.pathname==='/geometry') {
      try {
        const data = analyseLayoutGeometry(Number(url.searchParams.get('seed')),url.searchParams.get('fit')!=='single')
        const json = JSON.stringify(data,(_,value)=>value===Infinity?'Infinity':value)
        return res.writeHead(200,{'Content-Type':'application/json'}).end(json)
      } catch (error) {
        return res.writeHead(400).end(error.message)
      }
    }
    res.writeHead(404).end()
  })
  server.on('error',async error=>{
    if (error.code==='EADDRINUSE') {
      try {
        const response = await fetch(origin,{redirect:'error',signal:AbortSignal.timeout(2000)})
        if (response.ok && (await response.text()).includes('<title>Analyse layout geometry</title>')) {
          console.log('Layout geometry analysis is already running. Open',origin)
          return
        }
      } catch {
        // The listener did not respond as the geometry tool.
      }
      console.error('Port 4178 is occupied. Could not verify the geometry tool at',origin)
    } else console.error(error.message)
    process.exitCode = 1
  })
  server.listen(4178,'127.0.0.1',()=>console.log('Open',origin))
}
