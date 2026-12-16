import { createServer } from 'node:http'
import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { exportMap } from '../../map_generators/BoulderForestGenerator1/map_generation/exportMap.js'
import { exportCourse } from '../../course_setters/CourseSetter1/exportCourse.mjs'
import { get_course_map } from './get_course_map.mjs'

// TODO: Set regenerateMap back to true after layout development.
const regenerateMap = false
const dir = join(import.meta.dirname, 'tmp_dir')
const logoPath = join(dir,'lostandfound_logo.png')
mkdirSync(dir, {recursive:true})
const paths = ['boulders.csv','boulders_metadata.json','course_points.csv','course_points_metadata.json'].map(name => join(dir,name))

function validSeed(value) {
  const seed = Number(value)
  if (!Number.isInteger(seed) || seed < 1 || seed > 4294967295) throw Error('Invalid seed')
  return seed
}

function savedMap() {
  if (!existsSync(paths[0]) || !existsSync(paths[1]))
    throw Error('Missing saved boulders in tmp_dir. Set regenerateMap to true in test_get_course_map.mjs and restart.')
  const map = JSON.parse(readFileSync(paths[1],'utf8'))
  return {id:map.map_id,seed:map.generation.seed}
}

function generateMap(seed) {
  if (!regenerateMap) throw Error('Map generation is temporarily disabled.')
  exportMap(seed, paths[0], paths[1])
  return savedMap().id
}

function generateCourse(seed, mapId, marginMetres=42, reuseCourse=false) {
  if (!mapId || savedMap().id !== mapId) throw Error('The saved map changed. Refresh the preview.')
  if (reuseCourse) {
    const course = JSON.parse(readFileSync(paths[3],'utf8'))
    if (course.course_seed !== seed || course.map_id !== mapId)
      throw Error('The saved course changed. Generate the course again.')
  } else {
    exportCourse(seed, ...paths)
  }
  return get_course_map(...paths, existsSync(logoPath) ? logoPath : undefined, {preview:true,marginMetres}).svg
}

if (process.argv.length > 2) {
  const courseSeed = validSeed(process.argv[3])
  const mapId = regenerateMap ? generateMap(validSeed(process.argv[2])) : savedMap().id
  if (!regenerateMap) console.log('Reusing saved map',mapId,'and ignoring the map seed.')
  generateCourse(courseSeed, mapId)
  console.log('Generated course map in memory.')
} else {
  const origin = 'http://127.0.0.1:4175'
  createServer((req,res) => {
    const url = new URL(req.url,origin)
    res.setHeader('Cache-Control','no-store')
    if (req.method === 'GET' && url.pathname === '/') {
      res.setHeader('Content-Type','text/html')
      return res.end(readFileSync(new URL('./test_get_course_map.html',import.meta.url)))
    }
    try {
      if (req.method === 'GET' && url.pathname === '/logo_layout.mjs') {
        res.setHeader('Content-Type','text/javascript')
        return res.end(readFileSync(new URL('./logo_layout.mjs',import.meta.url)))
      }
      if (req.method === 'GET' && url.pathname === '/preview-map') {
        const map = regenerateMap ? null : savedMap()
        return res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify(map))
      }
      if (req.method !== 'POST' || !['/generate-map','/generate-course','/generate-layout'].includes(url.pathname) || req.headers.origin !== origin) {
        res.writeHead(404).end()
        return
      }
      const seed = validSeed(url.searchParams.get('seed'))
      if (url.pathname === '/generate-map') {
        const mapId = generateMap(seed)
        return res.writeHead(200,{'Content-Type':'text/plain'}).end(mapId)
      }
      const margin = Number(url.searchParams.get('margin') ?? 42)
      const svg = generateCourse(seed,url.searchParams.get('mapId'),margin,url.pathname === '/generate-layout')
      res.writeHead(200,{'Content-Type':'image/svg+xml'}).end(svg)
    } catch (error) {
      res.writeHead(400,{'Content-Type':'text/plain'}).end(error.message)
    }
  }).listen(4175,'127.0.0.1',()=>console.log('Open',origin))
}
