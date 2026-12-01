import { CityConfig } from './types';

export const GTA_CITIES: readonly CityConfig[] = [
  { name: 'Toronto', latitude: 43.6532, longitude: -79.3832 },
  { name: 'Brampton', latitude: 43.7315, longitude: -79.7624 },
  { name: 'Mississauga', latitude: 43.589, longitude: -79.6441 },
  { name: 'Vaughan', latitude: 43.8361, longitude: -79.4983 },
  { name: 'Oakville', latitude: 43.4675, longitude: -79.6877 },
  { name: 'Milton', latitude: 43.5183, longitude: -79.8774 },
  { name: 'Markham', latitude: 43.8561, longitude: -79.337 },
  { name: 'Richmond Hill', latitude: 43.8828, longitude: -79.4403 },
] as const;

export function findCity(name: string): CityConfig | undefined {
  const normalized = name.trim().toLowerCase();
  return GTA_CITIES.find((c) => c.name.toLowerCase() === normalized);
}
