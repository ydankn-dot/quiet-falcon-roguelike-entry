// Every tuning number, name and colour in one place. The playfield is a fixed
// 1280x720 logical area; the renderer scales it to the window, so no rule
// below depends on the screen size. The map is 78x38 ASCII cells at 13 px.
export const FIELD = { width: 1280, height: 720 };
export const MAP = { cols: 78, rows: 38, cell: 13, x: 8, y: 46 };
export const PANEL = { x: 1030, width: 242 };
export const LOG = { x: 8, y: 556, lines: 3 };

export const PLAYER = { maxHp: 20, baseDamage: 3, startHerbs: 1 };

// The nine regions, row-major, 3x3 over the map. Each region is 26x12 cells
// with a 1-cell wall border between neighbours; the borders hold the passes.
export const REGIONS = [
  { name: 'Trailhead', theme: 'meadow' },
  { name: 'Pinewood', theme: 'pines' },
  { name: 'Old Shrine', theme: 'shrine' },
  { name: 'Scree Slope', theme: 'scree' },
  { name: 'Frozen Tarn', theme: 'frozen' },
  { name: 'Goat Crags', theme: 'crags' },
  { name: 'Hermit Hollow', theme: 'hollow' },
  { name: 'Dark Ascent', theme: 'dark' },
  { name: 'The Peak', theme: 'peak' },
];

// Region rects: [x0, y0, x1, y1] inclusive, inside the map.
export function regionRect(index) {
  const col = index % 3;
  const row = Math.floor(index / 3);
  return { x0: col * 26, y0: row * 13, x1: col * 26 + 25, y1: row * 13 + 12 };
}

export const QUESTS = [
  {
    kind: 'relic',
    verb: 'Recover the relic',
    targetRegion: 8,
    targetName: 'the Sky Relic',
    clue: 'The relic sleeps beneath the peak\u2019s east face. Rope the chasm in the crags; the tarn freezes the uncloaked.',
    done: 'You lift the Sky Relic. The mountain goes quiet.',
  },
  {
    kind: 'curse',
    verb: 'Break the curse',
    targetRegion: 4,
    targetName: 'the Tarn Idol',
    clue: 'The idol in the frozen tarn binds the pass. Shatter it — and mind the dark ascent on your way home.',
    done: 'The idol cracks. Warmth returns to the pass.',
  },
  {
    kind: 'beast',
    verb: 'Drive out the beast',
    targetRegion: 6,
    targetName: 'the Cave Bear',
    clue: 'The cave bear dens in Hermit Hollow. Bait the goats\u2019 charge into the rocks, and do not fight it hungry.',
    done: 'The cave bear is driven off. The hollow is safe.',
  },
];

// Gear: each gates one danger. The seed shuffles which region hides which.
export const GEAR = {
  rope: { glyph: 'R', name: 'Rope', note: 'lets you cross the chasm' },
  lantern: { glyph: 'L', name: 'Lantern', note: 'lights the Dark Ascent' },
  cloak: { glyph: 'C', name: 'Warm Cloak', note: 'shields you from the tarn\u2019s cold' },
};

export const ENEMIES = {
  goat: { glyph: 'g', name: 'Mountain Goat', hp: 6, damage: 2 },
  wraith: { glyph: 'w', name: 'Snow Wraith', hp: 5, damage: 3 },
  bear: { glyph: 'B', name: 'Cave Bear', hp: 16, damage: 4 },
};

export const PALETTE = {
  backdrop: '#0d1117',
  panel: '#161c26',
  panelEdge: '#2c3648',
  text: '#e8e4d8',
  muted: '#8b93a3',
  dim: '#4a5262',
  title: '#f2c94c',
  player: '#ffd94d',
  goat: '#e8a34c',
  wraith: '#9fd8e8',
  bear: '#e5534b',
  hpGood: '#6fbf5a',
  hpLow: '#e5534b',
  wall: '#6b7280',
  floor: '#3a4152',
  grass: '#5a7a4a',
  pine: '#3f7a4a',
  peak: '#c8ccd4',
  water: '#4a90c2',
  chasm: '#05070a',
  bridge: '#8a6d3b',
  shrine: '#c9a86a',
  relic: '#ffd94d',
  idol: '#b06fd8',
  herb: '#7fd07f',
  food: '#e8a34c',
  tablet: '#d8c98a',
  warning: '#ff5a3c',
  logGood: '#8fd07f',
  logBad: '#ff7a5c',
};

export const FONT = '"DejaVu Sans Mono", "Courier New", monospace';
export const BEST_KEY = 'mountain-calls.best';
