// The game writes these signs in English whatever its language, so they are never translated.
export const SERVICE_SIGN = {
  hab: 'Habs',
  refinery: 'Refinery',
  cargo: 'Cargo Center',
  clinic: 'Clinic',
  food: 'Food & Drinks',
  shops: 'Shops',
  refuel: 'Refuel',
  repair: 'Repair',
  trade: 'Commodity Trading',
  freight: 'Freight Elevator',
  armistice: 'Armistice Zone',
} as const
export type Service = keyof typeof SERVICE_SIGN

export const SERVICE_ICON: Record<Service, string> = {
  hab: 'M3 18V7M3 13h18v5M21 18v-3a3 3 0 0 0-3-3h-7v1M7 11.5a1.5 1.5 0 1 0 0-.01',
  refinery: 'M4 20V10l5 3V10l5 3V6h6v14zM16 9h2M16 13h2',
  cargo: 'M3 8l9-5 9 5v8l-9 5-9-5zM3 8l9 5 9-5M12 13v8',
  clinic: 'M10 4h4v6h6v4h-6v6h-4v-6H4v-4h6z',
  food: 'M7 3v8M5 3v5a2 2 0 0 0 4 0V3M7 11v10M16 3c-2 2-2 7 0 9v9',
  shops: 'M4 9h16l-1-5H5zM5 9v11h14V9M9 20v-6h6v6',
  refuel: 'M4 20V5a1 1 0 0 1 1-1h8a1 1 0 0 1 1 1v15M3 20h12M6 8h6M14 9h2l2 2v6a1.5 1.5 0 0 0 3 0V9l-3-3',
  repair: 'M14.7 6.3a4 4 0 0 0-5 5L4 17l3 3 5.7-5.7a4 4 0 0 0 5-5l-2.4 2.4-2.6-.6-.6-2.6z',
  trade: 'M7 7h13l-3-3M17 17H4l3 3',
  freight: 'M4 4h16v16H4zM9 9l3-3 3 3M9 15l3 3 3-3',
  armistice: 'M12 3 5 6v5c0 4.5 3 8.3 7 10 4-1.7 7-5.5 7-10V6zM9 12l2 2 4-4',
}

export const PLACE_KIND: Record<string, string> = {
  system: 'System',
  star: 'Star',
  planet: 'Planet',
  moon: 'Moon',
  belt: 'Asteroid field',
  site: 'Mining site',
  city: 'City',
  station: 'Station',
  outpost: 'Outpost',
}
