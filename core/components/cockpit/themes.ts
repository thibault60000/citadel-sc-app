import type { Skin } from '../../lib/board'

interface Theme {
  id: Skin
  name: string
  hint: string
  // Background gradient, from top left to bottom right.
  ground: [string, string]
}

export const THEMES: Theme[] = [
  { id: 'hud', name: 'HUD', hint: 'Cold lines and targeting corners', ground: ['#05070a', '#0b1a26'] },
  { id: 'glass', name: 'Glass', hint: 'Discreet, the game shows through', ground: ['#05070a', '#0b1a26'] },
  { id: 'warbird', name: 'Squadron', hint: 'Painted metal, screws and radium needles', ground: ['#1d211f', '#121513'] },
  { id: 'phosphor', name: 'Phosphor', hint: 'Green cathode terminal, all in lines', ground: ['#07130b', '#020603'] },
  { id: 'brass', name: 'Brass', hint: 'Ivory dials and mahogany, ocean liner style', ground: ['#3a1d12', '#1e0e08'] },
  { id: 'neon', name: 'Neon', hint: 'Pink, purple and cyan overflowing with light', ground: ['#1b0636', '#05021a'] },
  { id: 'arcade', name: 'Arcade', hint: 'Big pixels and bold colours', ground: ['#232a6b', '#12163f'] },
  { id: 'blueprint', name: 'Drafting', hint: 'Engineer’s drawing, white on blue', ground: ['#0f3f8f', '#0a2c69'] },
  { id: 'plain', name: 'Panels', hint: 'Plain boxes, no effects', ground: ['#05070a', '#0b1a26'] },
  { id: 'bare', name: 'Bare', hint: 'Almost nothing behind the figures', ground: ['#05070a', '#0b1a26'] },
]

export const themeOf = (id: Skin): Theme => THEMES.find((x) => x.id === id) ?? THEMES[0]
