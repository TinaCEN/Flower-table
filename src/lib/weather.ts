export const WEATHERS = [
  { id: 'fair', name: 'Fair' },
  { id: 'drizzle', name: 'Fine rain' },
  { id: 'lattice', name: 'Lattice sun' },
  { id: 'sunset', name: 'Sunset' },
  { id: 'night', name: 'Fireflies' },
] as const

export type WeatherId = (typeof WEATHERS)[number]['id']

export function isWeather(value: unknown): value is WeatherId {
  return WEATHERS.some((item) => item.id === value)
}

export function skyFor(weather: WeatherId, fair: { from: string; to: string }) {
  if (weather === 'drizzle') return { from: '#e4eef3', to: '#b7c6cf' }
  if (weather === 'lattice') return { from: '#fff4d8', to: '#f0d7b0' }
  if (weather === 'sunset') return { from: '#ffc48a', to: '#e57aa0' }
  if (weather === 'night') return { from: '#2a354c', to: '#101622' }
  return fair
}
