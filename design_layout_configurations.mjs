import { createServer } from 'node:http'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { join } from 'node:path'
import { exportMap } from '../../map_generators/BoulderForestGenerator1/map_generation/exportMap.js'
import { exportCourse } from '../../course_setters/CourseSetter1/exportCourse.mjs'
import { get_course_map, previewCourseMap, layoutDefaults } from './get_course_map.mjs'
import { titleOutline } from './title_outline.mjs'
import { evaluate_layout_configurations } from './evaluate_layout_configurations.mjs'

// TODO: Set regenerateMap back to true after layout development.
const evaluating = process.argv[2] === '--evaluate'
const finalMap = process.argv[2] === '--final'
const regenerateMap = evaluating || finalMap
const tmp = join(import.meta.dirname, 'tmp_dir')
const dir = finalMap ? join(tmp,'final') : evaluating ? join(tmp,'evaluation') : tmp
const logoPath = join(tmp,'lostandfound_logo.png')
// Capture the revisions of the two imported exporters at startup. Scope Git's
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
mkdirSync(dir, {recursive:true})
const paths = ['boulders.csv','boulders_metadata.json','course_points.csv','course_points_metadata.json'].map(name => join(dir,name))

function validSeed(value) {
  const seed = Number(value)
  if (!Number.isInteger(seed) || seed < 1 || seed > 4294967295) throw Error('Invalid seed')
  return seed
}

function savedMap() {
  if (!existsSync(paths[0]) || !existsSync(paths[1]))
    throw Error('Missing saved boulders in tmp_dir. Set regenerateMap to true in design_layout_configurations.mjs and restart.')
  const map = JSON.parse(readFileSync(paths[1],'utf8'))
  return {id:map.map_id,seed:map.generation.seed}
}

// Only the preview receives these alternate title outlines.
function previewMap() {
  const map = savedMap()
  const titles = {}
  for (const offset of [0,10,100,1000]) {
    const {title,path,x1,x2,y2,inkHeight,bHeight} = titleOutline(map.seed+offset)
    titles[offset] = {title,d:path.toPathData(5),x1,y2,inkWidth:x2-x1,inkHeight,bHeight}
  }
  return {...map,titles}
}

function generateMap(seed) {
  if (!regenerateMap) throw Error('Map generation is temporarily disabled.')
  exportMap(seed, paths[0], paths[1])
  const map = JSON.parse(readFileSync(paths[1],'utf8'))
  if (!map.generation.git_commit_hash && generatorHash) {
    map.generation.git_commit_hash = generatorHash
    writeFileSync(paths[1],JSON.stringify(map,null,2)+'\n')
  }
  return savedMap().id
}

function generateCourse(seed, mapId, marginMetres=layoutDefaults.marginMetres, reuseCourse=false,mapLayoutColor) {
  if (!mapId || savedMap().id !== mapId) throw Error('The saved map changed. Refresh the preview.')
  if (reuseCourse) {
    const course = JSON.parse(readFileSync(paths[3],'utf8'))
    if (course.course_seed !== seed || course.map_id !== mapId)
      throw Error('The saved course changed. Generate the course again.')
  } else {
    const {metaData} = exportCourse(seed, ...paths, layoutDefaults.courseLayoutMargin, marginMetres)
    if (!metaData.git_hash && setterHash) {
      metaData.git_hash = metaData.generation?.git_commit_hash ?? metaData.git_commit_hash ?? setterHash
      writeFileSync(paths[3],JSON.stringify(metaData,null,2)+'\n')
    }
  }
  const courseName = 'Course of the day ' + new Date().toLocaleDateString('sv-SE')
  const inputs = [...paths,existsSync(logoPath) ? logoPath : undefined,courseName]
  return finalMap ? get_course_map(...inputs,mapLayoutColor,layoutDefaults.courseLayoutMargin,marginMetres).svg
    : previewCourseMap(...inputs,marginMetres).svg
}

if (!evaluating && !finalMap && process.argv.length > 2) {
  const courseSeed = validSeed(process.argv[3])
  const mapId = regenerateMap ? generateMap(validSeed(process.argv[2])) : savedMap().id
  if (!regenerateMap) console.log('Reusing saved map',mapId,'and ignoring the map seed.')
  generateCourse(courseSeed, mapId)
  console.log('Generated course map in memory.')
} else {
  const port = finalMap ? 4177 : evaluating ? 4176 : 4175
  const server = createServer((req,res) => {
    const origin = 'http://127.0.0.1:'+server.address().port
    const url = new URL(req.url,origin)
    res.setHeader('Cache-Control','no-store')
    if (req.method === 'GET' && url.pathname === '/') {
      res.setHeader('Content-Type','text/html')
      if (finalMap) return res.end(readFileSync(new URL('./test_get_course_map.html',import.meta.url)))
      const html = readFileSync(new URL('./design_layout_configurations.html',import.meta.url),'utf8')
      return res.end(evaluating ? html.replace('<html>', '<html data-evaluate>') : html)
    }
    try {
      if (req.method === 'GET' && url.pathname === '/logo_layout.mjs') {
        res.setHeader('Content-Type','text/javascript')
        return res.end(readFileSync(new URL('./logo_layout.mjs',import.meta.url)))
      }
      if (req.method === 'GET' && url.pathname === '/preview-map') {
        const map = regenerateMap ? null : previewMap()
        return res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify(map))
      }
      if (req.method !== 'POST' || !['/generate-map','/generate-course','/generate-layout'].includes(url.pathname) || req.headers.origin !== origin) {
        res.writeHead(404).end()
        return
      }
      const seed = validSeed(url.searchParams.get('seed'))
      if (url.pathname === '/generate-map') {
        generateMap(seed)
        return res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify(finalMap ? savedMap() : previewMap()))
      }
      const margin = finalMap ? layoutDefaults.marginMetres : Number(url.searchParams.get('margin') ?? layoutDefaults.marginMetres)
      const svg = generateCourse(seed,url.searchParams.get('mapId'),margin,url.pathname === '/generate-layout',url.searchParams.get('mapLayoutColor') ?? undefined)
      if (evaluating) {
        const course = JSON.parse(readFileSync(paths[3],'utf8'))
        const points = readFileSync(paths[2],'utf8').trim().split(/\r?\n/).slice(1)
          .map(row=>row.split(',').map(Number))
        const courseLayoutMargin = Number(url.searchParams.get('courseLayoutMargin') ?? layoutDefaults.courseLayoutMargin)
        const title = titleOutline(savedMap().seed).title
        const results = evaluate_layout_configurations(points,courseLayoutMargin,title,!course.isPortraitOrientation,margin)
        return res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify({svg,results}))
      }
      res.writeHead(200,{'Content-Type':'image/svg+xml'}).end(svg)
    } catch (error) {
      res.writeHead(400,{'Content-Type':'text/plain'}).end(error.message)
    }
  })
  server.once('error',error=>{
    if (error.code !== 'EADDRINUSE') throw error
    console.log('Port',port,'is busy. Using a free port instead.')
    server.listen(0,'127.0.0.1')
  })
  server.on('listening',()=>console.log('Open http://127.0.0.1:'+server.address().port))
  server.listen(port,'127.0.0.1')
}
