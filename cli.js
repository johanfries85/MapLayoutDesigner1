import { readFile, mkdir, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import { render } from './layout.js'

try {
  const [map, course, prefix] = process.argv.slice(2)
  if (!map || !course || !prefix) throw Error('Usage: node cli.js map.geojson course.geojson output/prefix')
  const read = async path => JSON.parse((await readFile(path, 'utf8')).replace(/^\uFEFF/, ''))
  const { svg, layout } = render(await read(map), await read(course))
  await mkdir(dirname(prefix), { recursive: true })
  await writeFile(prefix + '.svg', svg)
  await writeFile(prefix + '.layout.json', JSON.stringify(layout, null, 2) + '\n')
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
