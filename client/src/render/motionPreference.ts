/** Keep the live MediaQueryList so a changed OS preference applies immediately. */
export function reducedMotionPreference(): Pick<MediaQueryList, 'matches'> {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
}
