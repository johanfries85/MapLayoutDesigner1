// Keep the digit count and final glyph of the Boulder Forest title.
export function representativeSeed(seed) {
  if (!Number.isInteger(seed) || seed<1 || seed>9999) throw RangeError('Expected a seed from 1 to 9999')
  return seed<10 ? seed : 10**(String(seed).length-1)+seed%10
}
