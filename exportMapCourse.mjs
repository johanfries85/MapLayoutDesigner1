import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { renderFinalMap } from './get_course_map.mjs'

export function exportMapCourse(mapPath,mapMetadataPath,coursePath,courseMetadataPath,logoPath,
    courseName,mapLayoutColor,courseLayoutMargin,frameMargin,svgPath,csvPath) {
  const outputs = [svgPath,csvPath]
  if (outputs.some(path=>typeof path!=='string' || !path.trim()))
    throw new TypeError('Expected SVG and CSV output paths')
  const key = path=>process.platform==='win32' ? resolve(path).toLowerCase() : resolve(path)
  const inputs = [mapPath,mapMetadataPath,coursePath,courseMetadataPath,logoPath]
  if (key(svgPath)===key(csvPath) || inputs.some(p=>typeof p==='string' && outputs.some(o=>key(o)===key(p))))
    throw Error('Output paths must be distinct from each other and the inputs')
  const {svg,visible,metaData} = renderFinalMap(mapPath,mapMetadataPath,coursePath,courseMetadataPath,
    logoPath,courseName,mapLayoutColor,courseLayoutMargin,frameMargin)
  for (const path of outputs) mkdirSync(dirname(path),{recursive:true})
  writeFileSync(svgPath,svg)
  // Keep the original ground coordinates before SVG projection and rounding.
  writeFileSync(csvPath,['x,y',...visible.map(([x,y])=>x+','+y)].join('\n')+'\n')
  return metaData
}
