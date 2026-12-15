import { createServer } from 'node:http'
import { mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { exportMap } from '../../map_generators/BoulderForestGenerator1/map_generation/exportMap.js'
import { exportCourse } from '../../course_setters/CourseSetter1/exportCourse.mjs'
import { get_course_map } from './get_course_map.mjs'

const dir = join(import.meta.dirname, 'tmp_dir')
mkdirSync(dir, {recursive:true})
const paths = ['boulders.csv','boulders_metadata.json','course_points.csv','course_points_metadata.json'].map(name => join(dir,name))

function validSeed(value) {
  const seed = Number(value)
  if (!Number.isInteger(seed) || seed < 1 || seed > 4294967295) throw Error('Invalid seed')
  return seed
}

function currentMapId() {
  return JSON.parse(readFileSync(paths[1],'utf8')).map_id
}

function generateMap(seed) {
  exportMap(seed, paths[0], paths[1])
  return currentMapId()
}

function generateCourse(seed, mapId) {
  if (!mapId || currentMapId() !== mapId) throw Error('The saved map changed. Generate the map again.')
  exportCourse(seed, ...paths)
  return get_course_map(...paths, {preview:true}).svg
}

if (process.argv.length > 2) {
  const courseSeed = validSeed(process.argv[3])
  generateCourse(courseSeed, generateMap(validSeed(process.argv[2])))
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
    if (req.method !== 'POST' || !['/generate-map','/generate-course'].includes(url.pathname) || req.headers.origin !== origin) {
      res.writeHead(404).end()
      return
    }
    try {
      const seed = validSeed(url.searchParams.get('seed'))
      if (url.pathname === '/generate-map') {
        const mapId = generateMap(seed)
        return res.writeHead(200,{'Content-Type':'text/plain'}).end(mapId)
      }
      const svg = generateCourse(seed,url.searchParams.get('mapId'))
      res.writeHead(200,{'Content-Type':'image/svg+xml'}).end(svg)
    } catch (error) {
      res.writeHead(400,{'Content-Type':'text/plain'}).end(error.message)
    }
  }).listen(4175,'127.0.0.1',()=>console.log('Open',origin))
}
