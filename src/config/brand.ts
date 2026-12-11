import type { BrandColorToken } from '../types'

export const BRAND = {
  name: 'GLOWELLE BEAUTY & CARE',
  shortName: 'GLOWELLE',
  subtitle: 'BEAUTY & CARE',
  tagline: 'Your Glow, Your Beauty, Your Confidence.',
  description:
    'A calm, refined beauty and care destination crafted around luminous skin, thoughtful rituals, and everyday confidence.',
} as const

export const BRAND_PALETTE: readonly BrandColorToken[] = [
  {
    name: 'Blush Pink',
    hex: '#F2C6C2',
    usage: 'Soft warmth and signature highlights',
    swatchClass: 'bg-blush',
  },
  {
    name: 'Ivory',
    hex: '#FCFAF5',
    usage: 'Primary breathable page canvas',
    swatchClass: 'bg-ivory',
  },
  {
    name: 'Cream',
    hex: '#F4ECE1',
    usage: 'Secondary surfaces and editorial cards',
    swatchClass: 'bg-cream',
  },
  {
    name: 'White',
    hex: '#FFFFFF',
    usage: 'Crisp elevated panels and contrast',
    swatchClass: 'bg-pure-white',
  },
  {
    name: 'Rose Gold',
    hex: '#B77B6F',
    usage: 'Refined accents, borders, and active states',
    swatchClass: 'bg-rose-gold',
  },
  {
    name: 'Dark Brown',
    hex: '#3B2620',
    usage: 'Editorial typography and grounded anchors',
    swatchClass: 'bg-dark-brown',
  },
]
