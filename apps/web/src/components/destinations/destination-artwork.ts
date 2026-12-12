const files: Record<string, string> = {
  'earth-orbit': 'Earth',
  earth: 'Earth',
  moon: 'Moon',
  mars: 'Mars',
  saturn: 'Saturn',
  europa: 'Europa',
  mercury: 'mercury',
  venus: 'venus',
  jupiter: 'jupiter',
  uranus: 'uranus',
  neptune: 'neptune',
}

export function destinationArtwork(slug: string, small = false) {
  return Object.hasOwn(files, slug) ? `/media/destinations/${files[slug]}${small ? '-320' : ''}.webp` : undefined
}

export function isScientificArtwork(slug: string) {
  return ['mercury', 'venus', 'jupiter', 'uranus', 'neptune'].includes(slug)
}
