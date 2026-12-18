import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import opentype from 'opentype.js'

let titleFont
export function titleOutline(seed) {
  if (!Number.isSafeInteger(seed)) return null
  return measureTitleText('Boulder Forest '+seed)
}

export function measureTitleText(title) {
  if (!titleFont) {
    const segoe = join(process.env.WINDIR || 'C:/Windows','Fonts','segoeuib.ttf')
    titleFont = opentype.loadSync(existsSync(segoe) ? segoe :
      fileURLToPath(import.meta.resolve('@fontsource/arimo/files/arimo-latin-700-normal.woff')))
  }
  const path = titleFont.getPath(title,0,0,100)
  const {x1,x2,y1,y2} = path.getBoundingBox()
  const bTop = titleFont.getPath('B',0,0,100).getBoundingBox().y1
  return {title,path,x1,x2,y2,inkHeight:y2-y1,bHeight:y2-bTop}
}
