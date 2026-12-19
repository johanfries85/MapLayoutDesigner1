import { createRequire } from 'node:module'
import { representativeSeed } from './layout_parameter_group.mjs'

// Load on demand so the geometry analyser can regenerate a missing table.
const load = createRequire(import.meta.url)

export function parametersForTitle(title,aspect) {
  const match = /^Boulder Forest ([1-9][0-9]{0,3})$/.exec(title)
  if (!match) return null
  const {groups} = load('./layout_configuration_parameters.json')
  const group = groups[representativeSeed(Number(match[1]))]
  // A fallback font can have different ink bounds for the same title.
  return Math.abs(group.aspect-aspect)<1e-10 ? group.configurations : null
}

export function evaluateParameter(h,{a1,b1,HLim,a2,b2}) {
  return h<HLim ? a1*h+b1 : a2*h+b2
}

export function fittedRemovalArea(fits,h) {
  const w = evaluateParameter(h,fits.W), d = evaluateParameter(h,fits.D)
  const a = evaluateParameter(h,fits.A), b = evaluateParameter(h,fits.B)
  return {polygon:[[0,0],[w,0],[w,d-b],[w-a,d],[0,d]],radius:evaluateParameter(h,fits.R)}
}
