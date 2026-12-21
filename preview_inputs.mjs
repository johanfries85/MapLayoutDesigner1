import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { join } from 'node:path'
import { exportMap } from '../../map_generators/BoulderForestGenerator1/map_generation/exportMap.js'
import { exportCourse } from '../../course_setters/CourseSetter1/exportCourse.mjs'

// ownership exception to this read and this exact directory on shared desktops.
function exporterRevision(relativePath) {
  const cwd = join(import.meta.dirname,relativePath)
  if (!existsSync(join(cwd,'.git'))) return null
  try {
    return execFileSync('git',['-c','safe.directory='+cwd.replaceAll('\\','/'),'rev-parse','--verify','HEAD'],
      {cwd,encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim()
  } catch {
    console.warn('Revision unavailable for',cwd)
    return null
  }
}
const setterHash = exporterRevision('../../course_setters/CourseSetter1')
const generatorHash = exporterRevision('../../map_generators/BoulderForestGenerator1')

export function generatePreviewMap(seed,paths) {
  exportMap(seed, paths[0], paths[1])
  const map = JSON.parse(readFileSync(paths[1],'utf8'))
  if (!map.generation.git_commit_hash && generatorHash) {
    map.generation.git_commit_hash = generatorHash
    writeFileSync(paths[1],JSON.stringify(map,null,2)+'\n')
  }
}

export function generatePreviewCourse(seed,paths,courseLayoutMargin,frameMargin) {
  const {metaData} = exportCourse(seed, ...paths, courseLayoutMargin, frameMargin)
  if (!metaData.git_hash && setterHash) {
    metaData.git_hash = metaData.generation?.git_commit_hash ?? metaData.git_commit_hash ?? setterHash
    writeFileSync(paths[3],JSON.stringify(metaData,null,2)+'\n')
  }
}
