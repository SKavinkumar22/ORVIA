export type Category = 'ORBIT' | 'MOON' | 'TERRESTRIAL' | 'GAS_GIANT' | 'ICE_GIANT' | 'STATION'
export type Destination = {
  id: string
  slug: string
  name: string
  category: Category
  description: string
  radiusKm: number | null
  gravityMs2: number | null
  atmosphere: string
  temperature: string
  referenceDistanceKm: number
  distanceBasis: string
  scienceSources: string[]
  photoPath: string | null
  texturePath: string | null
  simulatedDurationHours: number
  experiences: string[]
  status: 'CONCEPT' | 'SIMULATION'
  featured: boolean
}

export const categories: Record<Category, string> = {
  ORBIT: 'Earth orbit',
  MOON: 'Moon',
  TERRESTRIAL: 'Rocky planet',
  GAS_GIANT: 'Gas giant',
  ICE_GIANT: 'Ice giant',
  STATION: 'Orbital station',
}

export const number = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 })
export const duration = (hours: number) => hours < 24
  ? `${number.format(hours)} h`
  : `${number.format(hours / 24)} days`
