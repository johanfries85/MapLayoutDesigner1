import { createServer } from 'node:http'
import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { exportMap } from '../../map_generators/BoulderForestGenerator1/map_generation/exportMap.js'
import { exportCourse } from '../../course_setters/CourseSetter1/exportCourse.mjs'
import { exportCourseMap } from './exportCourseMap.mjs'
import { layoutDefaults } from './get_course_map.mjs'

export function test_exportCourseMap(mapSeed=1,courseSeed=1) {
  const tmp = join(import.meta.dirname,'tmp_files')
  const dir = join(tmp,'exported')
  mkdirSync(tmp,{recursive:true})
  const paths = ['boulders.csv','boulders_metadata.json','course_points.csv','course_points_metadata.json']
    .map(name=>join(tmp,name))
  const logo = join(import.meta.dirname,'tmp_dir','lostandfound_logo.png')
  const {courseLayoutMargin,marginMetres} = layoutDefaults
  const svg = join(dir,'courseMap.svg'), csv = join(dir,'courseMap.csv')
  const metadataPath = join(dir,'courseMap_metadata.json')
  let loadedMap
  function generate(map,course) {
    if (!Number.isInteger(map) || map<1 || map>9999) throw Error('Invalid map seed')
    if (!Number.isInteger(course) || course<1 || course>4294967295) throw Error('Invalid course seed')
    if (loadedMap!==map || !existsSync(paths[0]) || !existsSync(paths[1])) {
      mkdirSync(tmp,{recursive:true})
      loadedMap = undefined
      exportMap(map,paths[0],paths[1])
      loadedMap = map
    }
    exportCourse(course,...paths,courseLayoutMargin,marginMetres)
    const name = 'Course of the day '+new Date().toLocaleDateString('sv-SE')
    exportCourseMap(...paths,existsSync(logo)?logo:undefined,name,undefined,
      courseLayoutMargin,marginMetres,svg,csv,metadataPath)
    // Keep the complete export available even if the files are moved.
    const metadata = readFileSync(metadataPath,'utf8')
    return {page:{...JSON.parse(metadata).page_mm,map,course},svg:readFileSync(svg),csv:readFileSync(csv),metadata}
  }
  let current = generate(mapSeed,courseSeed)
  const html = readFileSync(join(import.meta.dirname,'test_exportCourseMap.html'),'utf8')
  const server = createServer((req,res)=>{
    const origin = 'http://127.0.0.1:'+server.address().port
    const url = new URL(req.url,origin)
    if (req.method==='POST' && url.pathname==='/generate' && req.headers.origin===origin) {
      try {
        current = generate(Number(url.searchParams.get('map')),Number(url.searchParams.get('course')))
        return res.writeHead(204).end()
      } catch (error) {
        return res.writeHead(400).end(error.message)
      }
    }
    res.setHeader('Cache-Control','no-store')
    if (url.pathname==='/courseMap_metadata.json') return res.writeHead(200,{'Content-Type':'application/json'}).end(current.metadata)
    if (url.pathname==='/courseMap.svg') return res.writeHead(200,{'Content-Type':'image/svg+xml'}).end(current.svg)
    if (url.pathname==='/courseMap.csv') return res.writeHead(200,{'Content-Type':'text/csv'}).end(current.csv)
    if (url.pathname!=='/') return res.writeHead(404).end()
    res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'})
    res.end(html.replace('PAGE_SIZE',JSON.stringify(current.page)))
  })
  server.once('error',error=>{
    if (error.code!=='EADDRINUSE') throw error
    server.listen(0,'127.0.0.1')
  })
  server.on('listening',()=>console.log('Open http://127.0.0.1:'+server.address().port))
  return server.listen(4179,'127.0.0.1')
}

test_exportCourseMap(...process.argv.slice(2).map(Number))
