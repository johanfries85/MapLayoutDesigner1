import { writeFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { analyseLayoutGeometry } from './analyse_layout_geometry.mjs'
import { titleOutline } from './title_outline.mjs'
import { representativeSeed } from './evaluate_layout_configurations.mjs'

if (!existsSync(join(process.env.WINDIR || 'C:/Windows','Fonts','segoeuib.ttf'))) {
  throw Error('Generating the reference parameters requires Segoe UI Bold.')
}

const groups = {}
let maximum = -1, location
for (let seed=1; seed<=9999; seed++) {
  const key = representativeSeed(seed)
  if (groups[key]) {
    const {x1,x2,inkHeight} = titleOutline(seed)
    if (Math.abs((x2-x1)/inkHeight-groups[key].aspect)>1e-10) {
      throw Error('Unexpected title aspect ratio at seed '+seed)
    }
    continue
  }
  const {aspect,configurations,heights} = analyseLayoutGeometry(seed)
  const group = groups[key] = {aspect,configurations:{}}
  for (const {code,fits,rows,worst} of configurations) {
    group.configurations[code] = Object.fromEntries(fits.map(({a1,b1,HLim,a2,b2},i)=>
      ['WDABR'[i],{a1,b1,HLim:HLim===Infinity ? 99999999 : HLim,a2,b2}]))
    if (rows[worst][4]>maximum) {
      maximum = rows[worst][4]
      location = {seed,code,H:heights[worst]}
    }
  }
}
const data = {font:'Segoe UI Bold',minTitleWidth:1000,maxTitleWidth:1250,groups}
const json = JSON.stringify(data,null,2).replace(/\{\s*"a1"[^{}]*\}/g,block=>JSON.stringify(JSON.parse(block)))
writeFileSync(new URL('./layout_configuration_parameters.json',import.meta.url),json+'\n')
console.log(Object.keys(groups).length,'groups. Maximum sampled error (m)',maximum,location)
