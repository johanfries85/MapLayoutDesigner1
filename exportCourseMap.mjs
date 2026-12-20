import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { renderFinalMap } from './get_course_map.mjs'

export function exportCourseMap(mapPath,mapMetadataPath,coursePath,courseMetadataPath,logoPath,
    courseName,mapLayoutColor,courseLayoutMargin,frameMargin,
    courseMapSvgPath,courseMapCsvPath,courseMapMetadataPath) {
  const outputs = [courseMapSvgPath,courseMapCsvPath,courseMapMetadataPath]
  if (outputs.some(path=>typeof path!=='string' || !path.trim()))
    throw new TypeError('Expected SVG, CSV and JSON output paths')
  const key = path=>process.platform==='win32' ? resolve(path).toLowerCase() : resolve(path)
  const inputs = [mapPath,mapMetadataPath,coursePath,courseMetadataPath,logoPath]
  const destinations = new Set(outputs.map(key))
  if (destinations.size!==outputs.length || inputs.some(p=>typeof p==='string' && destinations.has(key(p))))
    throw Error('Output paths must be distinct from each other and the inputs')
  const {svg,visible,metaData} = renderFinalMap(mapPath,mapMetadataPath,coursePath,courseMetadataPath,
    logoPath,courseName,mapLayoutColor,courseLayoutMargin,frameMargin)
  for (const path of outputs) mkdirSync(dirname(path),{recursive:true})
  writeFileSync(courseMapSvgPath,svg)
  // Keep the original ground coordinates before SVG projection and rounding.
  writeFileSync(courseMapCsvPath,['x,y',...visible.map(([x,y])=>x+','+y)].join('\n')+'\n')
  writeFileSync(courseMapMetadataPath,JSON.stringify(metaData,null,2)+'\n')
  return metaData
}
