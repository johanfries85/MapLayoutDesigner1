import { createServer } from 'node:http'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { exportMap } from '../../map_generators/BoulderForestGenerator1/map_generation/exportMap.js'
import { exportCourse } from '../../course_setters/CourseSetter1/exportCourse.mjs'
import { get_course_map } from './get_course_map.mjs'

const dir = join(import.meta.dirname, 'tmp_dir')
mkdirSync(dir, {recursive:true})
const paths = ['boulders.csv','boulders_metadata.json','course_points.csv','course_points_metadata.json'].map(name => join(dir,name))

function generate(mapSeed, courseSeed) {
  for (const seed of [mapSeed, courseSeed])
    if (!Number.isInteger(seed) || seed < 1 || seed > 4294967295) throw Error('Invalid seed')
  exportMap(mapSeed, paths[0], paths[1])
  exportCourse(courseSeed, ...paths)
  const {svg, metaData} = get_course_map(...paths)
  writeFileSync(join(dir,'map_with_course.svg'),svg)
  writeFileSync(join(dir,'map_with_course_metadata.json'),JSON.stringify(metaData,null,2)+'\n')
  return svg
}

if (process.argv.length > 2) {
  generate(Number(process.argv[2]),Number(process.argv[3]))
  console.log('Saved layout in',dir)
} else {
  const origin = 'http://127.0.0.1:4175'
  createServer((req,res) => {
    const url = new URL(req.url,origin)
    res.setHeader('Cache-Control','no-store')
    if (req.method === 'GET' && url.pathname === '/') {
      res.setHeader('Content-Type','text/html')
      return res.end(readFileSync(new URL('./test_get_course_map.html',import.meta.url)))
    }
    if (req.method !== 'POST' || url.pathname !== '/generate' || req.headers.origin !== origin) {
      res.writeHead(404).end()
      return
    }
    try {
      const svg = generate(Number(url.searchParams.get('map')),Number(url.searchParams.get('course')))
      res.writeHead(200,{'Content-Type':'image/svg+xml'}).end(svg)
    } catch (error) {
      res.writeHead(400,{'Content-Type':'text/plain'}).end(error.message)
    }
  }).listen(4175,'127.0.0.1',()=>console.log('Open',origin))
}
