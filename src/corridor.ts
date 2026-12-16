export const sectorLength = 25
export const bay = sectorLength / 3
export const districts = [
  {
    name: '지하',
    walls: ['wall', 'arcade', 'laundry', 'station', 'diner'],
    light: [0.3, 1, 0.9],
    audio: 'underground',
    echo: 0.09,
  },
  {
    name: '폐쇄 병동',
    walls: ['ward', 'clinic', 'theatre'],
    light: [0.39, 0.74, 1],
    audio: 'ward',
    echo: 0.18,
  },
  {
    name: '심야 클럽',
    walls: ['neon', 'karaoke', 'lounge'],
    light: [1, 0.1, 0.39],
    audio: 'club',
    echo: 0.07,
  },
  {
    name: '스카이브리지',
    walls: ['transit', 'station', 'transit'],
    light: [0.26, 0.68, 1],
    audio: 'bridge',
    echo: 0.21,
  },
  {
    name: '그랜드 호텔',
    walls: ['hotel', 'suite', 'lobby'],
    light: [1, 0.66, 0.27],
    audio: 'hotel',
    echo: 0.14,
  },
  {
    name: '압력 공장',
    walls: ['steam', 'plant', 'furnace'],
    light: [1, 0.36, 0.12],
    audio: 'works',
    echo: 0.26,
  },
  { name: '플래시오버', walls: ['burn', 'ashes', 'blaze'], light: [1, 0.13, 0.025], audio: 'fire', echo: 0.1 },
  {
    name: '저편',
    walls: ['dream', 'shrine', 'voidwall'],
    light: [0.96, 0.63, 0.79],
    audio: 'dream',
    echo: 0.31,
  },
] as const
export const circuitLength = sectorLength * districts.length
export const lastBay = districts.length * 3 - 1
export function bayIndex(i: number) {
  const count = lastBay + 1
  return ((i % count) + count) % count
}
export type Wall = (typeof districts)[number]['walls'][number] | 'landing'
export function zoneAt(x: number) {
  return Math.floor(Math.max(0, x) / sectorLength) % districts.length
}
export function district(x: number) {
  return districts[zoneAt(x)]
}
export function hash(i: number) {
  i = Math.imul(i ^ (i >>> 16), 0x7feb352d)
  i = Math.imul(i ^ (i >>> 15), 0x846ca68b)
  return (i ^ (i >>> 16)) >>> 0
}
export function elevation(i: number, seed: number): Wall {
  if (i < -1) return 'station'
  i = bayIndex(i)
  if (i === lastBay) return 'landing'
  const block = Math.floor(i / 3)
  const walls = district(block * sectorLength).walls
  const salt = hash(seed + block * 31)
  const slot = i % 3
  if (walls.length > 3) return slot === 0 ? 'wall' : walls[1 + (((salt % 4) + slot - 1) % 4)]
  if (walls[0] === 'transit') return walls[slot]
  return walls[((salt % 3) + slot * (1 + (salt & 1))) % 3]
}

export const objects = {
  machine: ['wreck', 0, 'electric'],
  cabinet: ['furniture', 0, 'electric'],
  panel: ['furniture', 1, 'electric'],
  clock: ['furniture', 2, 'wood'],
  screens: ['furniture', 3, 'glass'],
  shelves: ['wreck', 1, 'wood'],
  case: ['wreck', 2, 'glass'],
  medicine: ['night', 0, 'glass'],
  speaker: ['night', 1, 'electric'],
  pane: ['night', 2, 'glass'],
  vase: ['night', 3, 'glass'],
  boiler: ['inferno', 0, 'electric'],
  hose: ['inferno', 1, 'glass'],
  lantern: ['inferno', 2, 'wood'],
  mirror: ['inferno', 3, 'glass'],
} as const
type Prop = keyof typeof objects

// Pick only among locations painted to accommodate the prop. Coordinates are
// horizontal pixel centers in the same 1568px paintings as the door jambs.
const spots: Record<Wall, readonly [number, Prop][]> = {
  wall: [[808, 'machine']],
  landing: [],
  station: [],
  arcade: [[1054, 'cabinet']],
  laundry: [[767, 'shelves']],
  diner: [[275, 'case']],
  ward: [[1187, 'medicine']],
  clinic: [[1260, 'medicine']],
  theatre: [[1125, 'medicine']],
  neon: [[427, 'speaker']],
  karaoke: [],
  lounge: [],
  transit: [
    [597, 'pane'],
    [967, 'pane'],
  ],
  hotel: [[1004, 'vase']],
  suite: [[557, 'clock']],
  lobby: [[655, 'vase']],
  steam: [[993, 'panel']],
  plant: [
    [839, 'boiler'],
    [245, 'boiler'],
  ],
  furnace: [[572, 'boiler']],
  burn: [[890, 'hose']],
  ashes: [],
  blaze: [[452, 'hose']],
  dream: [],
  shrine: [
    [246, 'lantern'],
    [1322, 'mirror'],
  ],
  voidwall: [
    [228, 'mirror'],
    [1333, 'screens'],
  ],
}
export function fixtureSpot(wall: Wall, i: number, seed: number) {
  const options = spots[wall]
  if (!options.length) return
  return options[hash(seed + bayIndex(i) * 19) % options.length]
}
export type Fixture = {
  echo: boolean
  cracked: boolean
  index: number
  x: number
  type: Prop
  broken: boolean
  age: number
}

export const wallWidth = bay + 0.012
export const wallUV: [number, number, number, number] = [0, 0.047, 1, 0.915]
function wallX(pixel: number) {
  return bay / 2 + (pixel / 1568 - 0.5) * wallWidth
}
type Motion = 'slide' | 'shutter' | 'double' | 'left' | 'right' | 'open' | 'pocket'
export type DoorSound = 'door' | 'elevator' | 'slide' | 'shutter'
// Pixel edges inside the painted jambs. Map them through the same crop as the wall quad.
function entrance(
  l: number,
  t: number,
  r: number,
  b: number,
  motion: Motion,
  tile: number,
  sound: DoorSound = 'door',
  duration = 0.235,
  glass?: [number, number, number, number],
) {
  const u = l / 1568,
    v = t / 672,
    du = (r - l) / 1568,
    dv = (b - t) / 672
  return {
    offset: wallX((l + r) / 2),
    width: du * wallWidth,
    height: (3.9 * dv) / wallUV[3],
    base: 3.9 * (1 - (v + dv - wallUV[1]) / wallUV[3]),
    u,
    v,
    du,
    dv,
    motion,
    tile,
    sound,
    duration,
    glass,
    lead: glass ? 0.14 : 0,
  }
}
export const entrances: Partial<Record<Wall, ReturnType<typeof entrance>>> = {
  station: entrance(1180, 381, 1329, 626, 'slide', 0, 'slide', 0.235, [0.765, 0.31, 0.23, 0.39]),
  wall: entrance(1068, 270, 1333, 638, 'shutter', 1, 'shutter', 0.29),
  clinic: entrance(475, 292, 739, 636, 'double', 2, 'door', 0.235, [0.74, 0.23, 0.17, 0.13]),
  neon: entrance(862, 344, 1080, 635, 'double', 3, 'door', 0.235, [0.75, 0.25, 0.355, 0.39]),
  hotel: entrance(691, 291, 878, 635, 'slide', 4, 'elevator', 0.29),
  theatre: entrance(1344, 290, 1469, 637, 'right', 5),
  karaoke: entrance(242, 286, 405, 635, 'left', 6),
  lounge: entrance(74, 320, 224, 635, 'left', 7),
  suite: entrance(1167, 296, 1315, 637, 'left', 8),
  diner: entrance(1175, 287, 1289, 630, 'pocket', 9, 'slide'),
  plant: entrance(1065, 378, 1229, 633, 'shutter', 11, 'shutter', 0.32),
  laundry: entrance(1023, 290, 1130, 636, 'open', -1),
}
export type Opening = { x: number; index: number; age: number; wall: Wall }
export class Street {
  readonly fixtures: Fixture[] = []
  readonly openings: Opening[] = []
  // One physical location per bay. A new visit gets its own coordinates and
  // animation age while the state of the previous visit survives eviction.
  private last: (Fixture | undefined)[] = []
  readonly fractures: (number | undefined)[] = []
  private next = -2
  constructor(readonly seed: number) {
    this.extend(0)
  }
  private extend(distance: number) {
    while (this.next * bay < distance + 17) {
      const i = this.next++
      const x = i * bay
      const wall = elevation(i, this.seed)
      const spot = fixtureSpot(wall, i, this.seed)
      const entry = i >= 0 ? entrances[wall] : undefined
      if (entry) this.openings.push({ x: x + entry.offset, index: i, age: -1, wall })
      if (spot) {
        const k = bayIndex(i)
        const old = this.last[k]
        const fixture = {
          index: i,
          x: x + wallX(spot[0]),
          type: spot[1],
          cracked: old?.cracked ?? false,
          broken: old?.broken ?? false,
          echo: old?.broken ?? false,
          age: old?.broken ? 3 : 0,
        }
        this.fixtures.push(fixture)
        this.last[k] = fixture
      }
    }
    while (this.fixtures.length && this.fixtures[0].x < distance - 22) this.fixtures.shift()
    while (this.openings.length && this.openings[0].x < distance - 22) this.openings.shift()
  }
  tick(dt: number, distance: number) {
    this.extend(distance)
    for (const f of this.fixtures) if (f.broken) f.age += dt
  }
  animateDoors(dt: number) {
    for (const door of this.openings) if (door.age >= 0 && door.age < 1) door.age += dt
  }
  breach(origin: number, left: number, right: number, side: number) {
    let selected: Opening | undefined
    for (const door of this.openings) {
      const dx = door.x - origin
      if (door.age >= 0 || door.x < left || door.x > right || Math.abs(dx) < 2.15) continue
      selected = door
      if (dx * side > 0) break
    }
    if (selected) selected.age = 0
    return selected
  }
  target(x: number, dir: number, reach: number, impact = false) {
    return this.fixtures.find(
      (f) => (!f.broken || (impact && f.echo)) && (f.x - x) * dir >= -0.45 && (f.x - x) * dir <= reach,
    )
  }
}

// Each technique changes what a move does, never only how much.
export const techniques = [
  ['Flying knee', 'Punch during a dash to strike through the pack.'],
  ['Aftershock', 'A launching kick sends a shockwave behind you.'],
  ['Redirect', 'Hold left or right during a parry to aim the reversal. Each reversal restores 6 health.'],
  ['Double time', 'Perfect slips refresh your dash and keep your combo alive.'],
  ['Chain reaction', 'Domino impacts hit harder, travel farther and restore 8 heat.'],
  ['Backbeat', 'Rear kicks stagger and build 12 heat.'],
  ['Rebound', 'Chase a wall slam with a punch.'],
  ['Relentless', 'A chase refreshes your dash and creates an opening.'],
  ['Recovery', 'Tap guard while reeling to regain your feet early.'],
] as const
