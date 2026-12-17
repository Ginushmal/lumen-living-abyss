export type SpeciesId =
  | 'aurelia'
  | 'vesper'
  | 'manta'
  | 'sepia'
  | 'sipho'
  | 'anguilla'
  | 'noctiluca'
  | 'balaena';

export interface SpeciesTrait {
  label: string;
  value: number; // 0..100
}

export interface SpeciesDef {
  id: SpeciesId;
  number: string;
  latin: string;
  common: string;
  range: string;
  size: string;
  zone: string;
  color: string;
  rgb: [number, number, number];
  lockedClue: string;
  note: string;
  traits: SpeciesTrait[];
  secret?: boolean;
}

export const SPECIES: SpeciesDef[] = [
  {
    id: 'aurelia',
    number: '01',
    latin: 'Aurelia nox',
    common: 'Moonwake Jelly',
    range: '600 – 4,000 m',
    size: '1.2 m bell',
    zone: 'Midnight',
    color: '#8af7ee',
    rgb: [138, 247, 238],
    lockedClue: 'It drifts where the blue ends. Let your light find it.',
    note: 'It does not hunt the light; it remembers it. Each pulse is a sentence handed down through a thousand translucent generations, spoken only to the dark.',
    traits: [
      { label: 'Radiance', value: 74 },
      { label: 'Rarity', value: 28 },
      { label: 'Grace', value: 94 },
    ],
  },
  {
    id: 'vesper',
    number: '02',
    latin: 'Vesper lucerna',
    common: 'Lantern Shoal',
    range: '200 – 2,500 m',
    size: '9 cm each',
    zone: 'Twilight – Midnight',
    color: '#d3ff8e',
    rgb: [211, 255, 142],
    lockedClue: 'Release a light and wait. They are never far behind.',
    note: 'A single lantern is a question. A hundred lanterns turning together is an answer. They will follow anyone brave enough to glow.',
    traits: [
      { label: 'Radiance', value: 66 },
      { label: 'Rarity', value: 34 },
      { label: 'Grace', value: 88 },
    ],
  },
  {
    id: 'manta',
    number: '03',
    latin: 'Manta umbra',
    common: 'Dusk Manta',
    range: '0 – 1,200 m',
    size: '5.5 m wingspan',
    zone: 'Sunlight – Twilight',
    color: '#a9c1ff',
    rgb: [169, 193, 255],
    lockedClue: 'At dusk it crosses the high water, wearing the night sky.',
    note: 'It carries the night sky on its back — old stars mapped in living light. Sailors below the sea once steered by them.',
    traits: [
      { label: 'Radiance', value: 58 },
      { label: 'Rarity', value: 62 },
      { label: 'Grace', value: 96 },
    ],
  },
  {
    id: 'sepia',
    number: '04',
    latin: 'Sepia vitrea',
    common: 'Glass Cuttle',
    range: '400 – 2,000 m',
    size: '28 cm mantle',
    zone: 'Twilight – Midnight',
    color: '#ff8fb8',
    rgb: [255, 143, 184],
    lockedClue: 'Be still. It is curious about the quiet.',
    note: 'It comes only when you stop chasing it. Glass-bodied, colour-minded, it thinks in hues we have no names for yet.',
    traits: [
      { label: 'Radiance', value: 72 },
      { label: 'Rarity', value: 78 },
      { label: 'Grace', value: 86 },
    ],
  },
  {
    id: 'sipho',
    number: '05',
    latin: 'Siphonophora corda',
    common: 'Chandelier Colony',
    range: '1,000 – 5,500 m',
    size: '11 m colony',
    zone: 'Midnight – Abyssal',
    color: '#ff9ccf',
    rgb: [255, 156, 207],
    lockedClue: 'Descend past a thousand metres. Something is hanging there.',
    note: 'Not one animal, but a parliament of them: bells, stings and lanterns agreeing, for a little while, to be a single chandelier.',
    traits: [
      { label: 'Radiance', value: 88 },
      { label: 'Rarity', value: 66 },
      { label: 'Grace', value: 76 },
    ],
  },
  {
    id: 'anguilla',
    number: '06',
    latin: 'Anguilla fulgur',
    common: 'Storm Eel',
    range: '4,000 – 8,000 m',
    size: '3.4 m ribbon',
    zone: 'Abyssal – Hadal',
    color: '#a99bff',
    rgb: [169, 155, 255],
    lockedClue: 'Go deeper than four thousand metres, then sound the dark.',
    note: 'Eleven thousand volts, politely folded. It hears a sonar pulse the way a struck bell hears another, and answers in lightning.',
    traits: [
      { label: 'Radiance', value: 95 },
      { label: 'Rarity', value: 82 },
      { label: 'Grace', value: 60 },
    ],
  },
  {
    id: 'noctiluca',
    number: '07',
    latin: 'Noctiluca aurora',
    common: 'Aurora Bloom',
    range: 'Everywhere, every fifth light',
    size: 'Uncountable',
    zone: 'The water itself',
    color: '#ffd685',
    rgb: [255, 214, 133],
    lockedClue: 'The water remembers every light you give it.',
    note: 'Every light you give the water returns as a meadow of stars. The sea keeps no accounts, and yet it remembers generosity.',
    traits: [
      { label: 'Radiance', value: 100 },
      { label: 'Rarity', value: 54 },
      { label: 'Grace', value: 82 },
    ],
  },
  {
    id: 'balaena',
    number: '08',
    latin: 'Balaena lucis',
    common: 'The Light Whale',
    range: 'Below the maps',
    size: '38 m',
    zone: 'The unmapped deep',
    color: '#c5fff5',
    rgb: [197, 255, 245],
    secret: true,
    lockedClue: 'Three knocks wake what sleeps below.',
    note: 'Older than the maps. It surfaces only when the abyss has been answered three times — a continent of quiet light, passing through.',
    traits: [
      { label: 'Radiance', value: 100 },
      { label: 'Rarity', value: 100 },
      { label: 'Grace', value: 99 },
    ],
  },
];

export const SPECIES_BY_ID: Record<SpeciesId, SpeciesDef> = Object.fromEntries(
  SPECIES.map((s) => [s.id, s]),
) as Record<SpeciesId, SpeciesDef>;

export const TOTAL_SPECIES = SPECIES.length;
