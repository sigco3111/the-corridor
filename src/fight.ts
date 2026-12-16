import {
  entrances,
  type DoorSound,
  type Wall,
  objects,
  Street,
  district,
  circuitLength,
  bay,
  bayIndex,
  sectorLength,
  techniques,
  zoneAt,
  hash,
  type Fixture,
} from './corridor'
import { Director, warden, double, type Boss, type Threat, type Enemy } from './director'
export const clamp = (n: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, n))
export const step = 1 / 120
export const fieldWarning = 1.25
const backEdge = -0.84
const parryWindow = 0.255
const spacing = 0.71
export const actions = ['jab', 'kick', 'guard', 'dash', 'rush', 'loot', 'one', 'two'] as const
export type Action = (typeof actions)[number]
export type Cue =
  | 'swing'
  | 'thud'
  | 'crack'
  | 'counter'
  | 'hurt'
  | 'break'
  | 'dash'
  | 'chase'
  | 'danger'
  | 'breaker'
  | 'snare'
  | 'warning'
  | 'charge'
  | 'pickup'
  | 'fall'
  | 'step'
  | 'go'
  | 'glass'
  | 'wood'
  | 'electric'
  | DoorSound
  | 'finish'
  | 'grip'
  | 'wind'
  | 'scuff'
  | 'print'
  // Blood: a light hit, a heavy one, a blade, a body at rest, a wall slam, a bleeding step.
  | 'blood'
  | 'gash'
  | 'cut'
  | 'pool'
  | 'palm'
  | 'drip'
  // The Collector's fake tell, and the Baksu's bells.
  | 'feint'
  | 'bell'
  // Weapon contact by material, and a weapon breaking apart.
  | 'clang'
  | 'whack'
  | 'smash'
  | 'snap'
  | 'evade'
  | 'slam'
  | 'domino'
  | 'throw'
  | 'stagger'
  | 'vent'
  | 'slip'
  | 'mend'
  | 'wrap'
  | 'surge'
  | 'flash'
  | 'fracture'
  | 'rewind'
  | 'echo'
  | 'resonance'
  | 'phase'
export type Impact = { role?: Role; x: number; y: number; z: number; dir: number; kind: Cue; arm?: Arm }
// Bosses whose hits open a bleeding wound, like the knife man's.
const bladed = new Set(['The Collector', 'The Butcher', 'The Baksu'])
export const items = ['응급처치', '강철 붕대', '서지', '플래시 카메라'] as const
// Pickups for the hero. A weapon turns punch into a swing that no one can slip and kick into a throw
// that breaks any windup, but it wears out, cannot grab, and a heavy hit knocks it loose.
// `sweep` is how many men one swing can catch; `crush` breaks the bouncer's guard.
export const arsenal = {
  hammer: { name: '발톱 망치', uses: 24, damage: 30, reach: 1.5, time: 0.3, contact: 0.11, sweep: 1, crush: true, thrown: 46, sound: 'clang' },
  pipe: { name: '강관', uses: 12, damage: 27, reach: 1.8, time: 0.4, contact: 0.15, sweep: 2, crush: true, thrown: 38, sound: 'clang' },
  bat: { name: '야구 배트', uses: 9, damage: 25, reach: 1.85, time: 0.42, contact: 0.16, sweep: 3, crush: false, thrown: 34, sound: 'whack' },
  sashimi: { name: '사시미 칼', uses: 12, damage: 18, reach: 1.35, time: 0.22, contact: 0.07, sweep: 1, crush: false, thrown: 42, sound: 'thud' },
  soju: { name: '소주병', uses: 1, damage: 38, reach: 1.4, time: 0.32, contact: 0.11, sweep: 1, crush: false, thrown: 36, sound: 'smash' },
} as const
export type Arm = keyof typeof arsenal
type Held = { kind: Arm; uses: number }
type Loose = Held & { x: number; z: number }
type Flight = Held & { x: number; y: number; z: number; vx: number; dir: number; age: number }
// Which weapons each district leaves lying around. The hammer waits in the hotel, as it did for Dae-su.
const armory: Record<string, readonly Arm[]> = {
  '지하': ['pipe', 'bat', 'soju'],
  '폐쇄 병동': ['pipe', 'sashimi'],
  '심야 클럽': ['soju', 'bat', 'sashimi'],
  '스카이브리지': ['pipe', 'bat'],
  '그랜드 호텔': ['hammer', 'soju'],
  '압력 공장': ['pipe', 'bat'],
  '플래시오버': ['pipe', 'bat'],
  '저편': ['hammer', 'sashimi', 'soju'],
}
export const uses = ['HP +35', '강화 공격 8회', '8초 슬로모션', '눈부신 섬광 3회']
type Pocket = { item: number; charges: number }
type Role = 'hero' | Enemy
type Hit = 'light' | 'launch' | 'collision' | 'armor'
type Move =
  | 'idle'
  | 'guard'
  | 'dash'
  | 'jab'
  | 'cross'
  | 'lift'
  | 'kick'
  | 'hurt'
  | 'down'
  | 'wind'
  | 'strike'
  | 'recover'
  | 'weave'
  | 'hold'
  | 'caught'
  | 'chase'
  | 'knee'
  | 'smash'
  | 'enter'
  | 'backoff'
  | 'clinch'
  | 'held'
  | 'stagger'
  | 'rear'
  | 'toss'
  | 'flank'
  | 'arrive'
  | 'miss'
  | 'brace'
  | 'rise'
  | 'swing'
  | 'hurl'
  | 'flash'
const contactTimes: Partial<Record<Move, number>> = {
  jab: 0.053, cross: 0.053, kick: 0.127, lift: 0.105, rear: 0.067, knee: 0.115, smash: 0.115,
}
const stats = {
  hero: { hp: 100, speed: 4.7, reach: 1.36, wind: 0, damage: 0 },
  grab: { hp: 86, speed: 1.94, reach: 1.1, wind: 0.62, damage: 19 },
  counter: { hp: 71, speed: 2.14, reach: 1.36, wind: 0.46, damage: 14 },
  suit: { hp: 58, speed: 1.63, reach: 1.22, wind: 0.58, damage: 12 },
  rush: { hp: 48, speed: 2.88, reach: 1.63, wind: 0.4, damage: 10 },
  tank: { hp: 135, speed: 1.23, reach: 1.4, wind: 0.83, damage: 25 },
  wolf: { hp: 190, speed: 2.3, reach: 1.55, wind: 0.47, damage: 16 },
}
// Seconds a dash that slipped nothing costs him.
const recovery = 1.2
// The Grand Hotel staffs every third place with a specialist.
const hotel = 4
const promotion = (wave: number): Enemy => (wave % 2 ? 'counter' : 'wolf')
export class Fighter {
  role: Role
  x: number
  z: number
  dir: number
  hp: number
  max: number
  move: Move = 'idle'
  entry?: Wall
  time = 0
  length = 0
  travel = 0
  walking = false
  private fromX = 0
  private fromZ = 0
  flash = 0
  cooldown = 0
  vx = 0
  launch = 0
  launchDuration = 0
  chain = 0
  strain = 0
  wallTime = 0
  hazard = -1
  get limit() {
    return this.boss ? 112 : this.role === 'tank' ? 72 : 46
  }
  second = false
  // The Collector shows this windup's tell and holds the cut. Baited: the hero guarded the feint.
  feint = false
  baited = false
  laneStart = 0
  bodyHit = false
  // Let out of a cell by the Warden.
  inmate = false
  read?: 'kick' | 'punch'
  rematch = 0
  anticipates?: 'punch' | 'kick'
  variant = 0
  // A foe has tripped over a body, or the hero's dash came while winded.
  stumbled = false
  boss?: Boss
  threat: Threat = 'strike'
  order = 0
  attacks = 0
  laneEnd = 0
  get reach() {
    return stats[this.role].reach + 0.17
  }
  get width() {
    return this.threat === 'snare' ? 0.34 : this.role === 'tank' ? 0.93 : 0.63
  }
  get range() {
    return this.threat === 'snare'
      ? 3.65
      : this.threat === 'break'
        ? 3.2
        : this.threat === 'drive'
          ? 2.85
          : this.reach
  }
  // The contact time survives hit stop and follows the pose into recorded exposures.
  contact = 0
  get committed() {
    return this.move === 'wind' && this.threat !== 'strike'
  }
  get enraged() {
    return !!this.boss && this.hp * 2 <= this.max
  }
  circled = false
  slammed = false
  constructor(role: Role, x: number, z: number, wave = 1) {
    this.role = role
    this.x = x
    this.z = z
    this.dir = role === 'hero' ? 1 : -1
    this.max = this.hp = stats[role].hp + Math.floor(Math.log2(wave)) * 4
  }
  start(move: Move, length = 0, contact = contactTimes[move] ?? 0) {
    this.contact = contact
    if (move !== 'wind' && move !== 'weave') this.read = undefined
    this.feint = this.baited = false
    this.entry = undefined
    this.move = move
    this.length = length
    this.time = 0
    this.walking = false
  }
  tick(dt: number) {
    this.time += dt
    this.flash = Math.max(0, this.flash - dt)
    this.cooldown -= dt
    this.x += this.vx * dt
    this.vx *= Math.exp(-dt * (this.launch > 0 ? 3.4 : 14))
    this.launch = Math.max(0, this.launch - dt)
    this.walking = false
  }
  walk(x: number, z: number) {
    this.fromX = this.x
    this.fromZ = this.z
    this.x += x
    this.z += z
    this.walking = x !== 0 || z !== 0
  }
  finishWalk() {
    if (!this.walking) return
    const dist = Math.hypot(this.x - this.fromX, this.z - this.fromZ)
    this.travel += dist
    this.walking = dist > 0.0005
  }
}

export class Input {
  x = 0
  z = 0
  held = new Set<Action>()
  buffer = new Map<Action, number>()
  jabDir = 0
  kickDir = 0
  choice?: number
  press(a: Action, x = this.x) {
    if (a === 'kick') this.kickDir = Math.sign(x)
    if (a === 'jab') this.jabDir = Math.sign(x)
    this.held.add(a)
    this.buffer.set(a, 0.16)
  }
  take(a: Action) {
    return this.buffer.size !== 0 && this.buffer.delete(a)
  }
  tick() {
    for (const [a, t] of this.buffer) {
      if (t <= step) this.buffer.delete(a)
      else this.buffer.set(a, t - step)
    }
  }
  clear() {
    this.choice = undefined
    this.kickDir = this.jabDir = this.x = this.z = 0
    this.held.clear()
    this.buffer.clear()
  }
}

function exposure(h: Fighter) {
  const { move, time, length, x, z, dir, travel, walking } = h
  return { move, time, length, x, z, dir, travel, walking, contact: h.contact, bodyHit: h.bodyHit }
}
type Exposure = ReturnType<typeof exposure>
function signature(move: Move): Threat | undefined {
  switch (move) {
    case 'kick':
    case 'rear':
    case 'smash':
    case 'knee':
      return 'break'
    case 'cross':
    case 'lift':
    case 'chase':
      return 'drive'
    case 'jab':
      return 'strike'
    case 'toss':
    case 'brace':
    case 'clinch':
      return 'snare'
  }
}
type Memory = {
  score: number
  frames: readonly Exposure[]
  role: Role
  variant: number
  boss?: Boss
  x: number
  dir: number
  worn: boolean
}
export class Run {
  hero = new Fighter('hero', 0, 0)
  foes: Fighter[] = []
  fallen: Fighter[] = []
  scars: { x: number; y: number }[] = []
  grip?: Fighter
  swapping = false
  private aim = 0
  wardenWins = 0
  get wardenPrize() {
    const health = Math.max(0, 10 - 5 * this.wardenWins)
    const heal = this.wardenWins === 0 ? 20 : 10
    return { health, heal }
  }
  private film: Exposure[] = []
  private sample = 0
  memories: (Memory | undefined)[] = []
  previous: (Memory | undefined)[] = []
  projection?: { cut: Memory; age: number; x: number }
  lastFall?: Memory
  get defeat(): Memory | undefined {
    if (this.hero.hp || !this.film.length) return
    const { x, dir } = this.film.at(-1)!
    return { score: 0, frames: this.film.slice(), role: 'hero', variant: 0, x, dir, worn: this.wear >= 50 }
  }
  private rival?: Boss
  private played = -1
  private deliberate = false
  private rushUsed = false
  rushTime = 0
  elapsed = 0
  rest = 0
  zoom = 1
  get condition() {
    return this.hero.hp <= 20 || this.wind
      ? 4
      : this.wear >= 145 || this.circuit
        ? 3
        : this.wear >= 70 || this.hero.hp < 45
          ? 2
          : this.wear >= 22
            ? 1
            : 0
  }
  private turned = 0
  private guardDrain = 0
  private fieldId = 0
  field?: { id: number; x: number; age: number; fire: boolean; radius: number; duration: number }
  private nextField = 2.6
  beat = 0
  phaseTime = 0
  get zone() {
    return zoneAt(this.farthest)
  }
  get circuit() {
    return Math.floor(this.farthest / circuitLength)
  }
  private get boundary() {
    return (this.circuit + 1) * circuitLength
  }
  get inCombat() {
    return !this.next || this.duel
  }
  readonly street: Street
  private director: Director
  leader?: Fighter
  opening = 0
  private punish = false
  private launched?: Fighter
  private pursuit?: { target: Fighter; side: number; reverse: boolean }
  get canChase() {
    const f = this.launched
    return !!f && f.hp > 0 && f.move === 'hurt' && f.time < 0.32 && !this.active
  }
  get crossing() {
    return this.pursuit?.reverse ?? false
  }
  wear = 0
  wind = 0
  // Seconds of bleeding left from a blade. First aid closes the wound.
  bleed = 0
  revived = false
  checkpoint = sectorLength
  offer = false
  duel = false
  // The Baksu kills the lights in his second phase. Only his bells and blades show.
  dark = false
  private darkClock = 0
  private released = false
  readonly trained = new Set<(typeof techniques)[number][0]>()
  private capture?: Fighter
  get escapeReady() {
    return !!this.capture && this.hero.time >= 0.45 && this.hero.time <= 0.88
  }
  private executing = false
  wave = 0
  kills = 0
  combo = 0
  longest = 0
  heat = 0
  farthest = 0
  clock = 0
  freeze = 0
  shake = 0
  camera = 1.4
  left = 0
  right = 0
  drop?: { x: number; item: number }
  pockets: (Pocket | null)[] = [{ item: 0, charges: 1 }, null]
  wraps = 0
  surge = 0
  call = ''
  callTime = 0
  rush = 0
  cutIn = 0
  // Seconds left on a boss's intro card. The sim holds still under it.
  entrance = 0
  // The weapon in the hero's hands, those lying in the corridor, and one in the air.
  armed?: Held
  // The last weapon he held. A throw or a break ends its motion on that sheet, empty-handed.
  wielded?: Arm
  arms: Loose[] = []
  flying?: Flight
  private armTime = 0
  // Threats the player has answered, kept across runs by the page. Each hint retires after three.
  mastery = { parry: 0, slip: 0, step: 0 }
  immune = 0
  private comboTime = 0
  private streak = 0
  private link = 0
  private dodge = 0
  // A dash that slips nothing leaves the hero winded. Until it passes, another dash is only a stumble:
  // a short step with no slip and no invulnerability. Mashing must never beat reading the tell.
  private winded = 0
  // Climbs from 0 after a wasted dash to 1 once he can dash cleanly again.
  get breath() {
    return clamp(1 - this.winded / recovery)
  }
  private guard = 0
  private active = 0
  private heavy = false
  private next = 0
  collected?: { x: number; item: number; slot: number; age: number }
  private cue: (event: Impact) => void
  constructor(cue: (event: Impact) => void, seed = Math.floor(Math.random() * 0x10000000)) {
    this.street = new Street(seed)
    this.director = new Director(seed)
    this.cue = cue
    this.advance()
  }
  // Every role a wave can send from here. A wave fought in the hotel promotes some of its crew.
  lineup(wave: number) {
    const roles = this.director.lineup(wave)
    if (this.zone === hotel || zoneAt(this.farthest + sectorLength) === hotel) roles.push(promotion(wave))
    return roles
  }
  fork(cue: (event: Impact) => void = () => {}): Run {
    // Clone the graph in one operation: a grappler, leader or chase target must
    // still point to the same actor as its entry in foes. Never clone live callbacks.
    const copy: Run = Object.assign(
      Object.create(Run.prototype),
      structuredClone({
        ...this,
        cue: null,
        line: [],
        packed: [0],
        film: null,
        lastFall: null,
        memories: null,
        previous: null,
        projection: null,
      }),
      // The samples and completed takes are immutable. Seek points only need their own cursors and lists.
      {
        cue,
        lastFall: this.lastFall,
        film: this.film.slice(),
        memories: this.memories.slice(),
        previous: this.previous.slice(),
        projection: this.projection && { ...this.projection },
      },
    )
    Object.setPrototypeOf(copy.street, Street.prototype)
    Object.setPrototypeOf(copy.director, Director.prototype)
    Object.setPrototypeOf(copy.hero, Fighter.prototype)
    for (const f of [...copy.foes, ...copy.fallen]) Object.setPrototypeOf(f, Fighter.prototype)
    return copy
  }
  get strayShadow() {
    if (this.circuit < 2 || this.projection || !this.hero.hp) return
    return this.film.at(-Math.min(12, this.circuit * 2))
  }
  private remember(f: Fighter, dir: number, hit: Hit) {
    const slot = this.zone
    // At the landing we want to see the same two suits from the very first encounter.
    if (slot === 0 && this.memories[0] && this.farthest % circuitLength > bay) return
    const score =
      (f.boss ? 100 : 0) + (hit === 'collision' ? 24 : 0) + (this.executing ? 15 : 0) + Math.min(12, this.combo)
    if ((this.memories[slot]?.score ?? -1) >= score) return
    this.memories[slot] = {
      score,
      frames: [...this.film, exposure(this.hero)],
      role: f.role,
      variant: f.variant,
      boss: f.boss,
      x: f.x,
      dir,
      worn: this.condition >= 2,
    }
  }
  private recordStep() {
    if (this.offer || !this.hero.hp) return
    if (this.projection && (this.projection.age += step) > 2.4) this.projection = undefined
    if (--this.sample > 0) return
    this.sample = 10
    if (this.film.length === 12) this.film.shift()
    this.film.push(exposure(this.hero))
    if (!this.lastFall && !this.circuit) return
    const slot = this.zone
    const fall = this.lastFall
    const cut = fall && this.farthest >= fall.x - 3.6 ? fall : this.previous[slot]
    if (!cut) return
    const x = cut.role === 'hero' ? cut.x : cut.x + circuitLength
    if (cut === fall) {
      this.lastFall = undefined
      this.say('Last fall', 1.25)
    } else if (this.played === slot || this.farthest < x - 4.5 || this.projection) return
    this.played = slot
    this.projection = { cut, x, age: 0 }
    this.cue({ kind: 'echo', x, y: 1, z: -1, dir: cut.dir })
  }
  private emit(kind: Cue, who = this.hero, y = 1.28, dir = who.dir) {
    this.cue({ kind, role: who.role, x: who.x, y, z: who.z, dir })
  }
  private say(msg: string, duration = 0.68) {
    this.call = msg
    this.callTime = duration
  }
  get area() {
    return district(this.farthest)
  }
  get nextSkill() {
    const start = hash(this.street.seed + this.checkpoint) % techniques.length
    for (let i = 0; i < techniques.length; i++) {
      const k = (start + i) % techniques.length
      if (!this.trained.has(techniques[k][0])) return k
    }
    return -1
  }
  get lesson() {
    const k = this.nextSkill
    return k < 0 ? ['숨 돌리기', '재기의 바람을 회복하거나 열기 100을 얻습니다.'] : techniques[k]
  }
  private learn() {
    const k = this.nextSkill
    const name = this.lesson[0]
    if (k < 0) {
      if (this.revived) this.revived = false
      else this.heat = 100
    } else this.trained.add(techniques[k][0])
    return name
  }
  private choose(index: number) {
    if (!this.offer) return
    this.offer = false
    const h = this.hero
    if (index === 0 && h.hp < h.max) {
      h.hp = Math.min(h.max, h.hp + 55)
      this.say('Treated', 1.1)
    } else if (index === 1) this.say(this.learn(), 1.25)
    else if (index === 0) {
      this.wraps += 12
      this.emit('wrap')
      this.say('Iron wraps', 1.1)
    } else if (index === 2) {
      this.duel = true
      this.released = false
      this.left = h.x - 3.8
      this.right = Math.min(h.x + 5.6, this.boundary - 6.5)
      this.spawnLeader(warden, 3.55, Math.round(warden.hp * (1 + 0.15 * this.wardenWins)))
    }
    if (!this.duel) {
      this.checkpoint += sectorLength
      this.resumeWalk()
    }
    if (index >= 0) this.emit('go')
  }
  get freePocket() {
    return this.pockets.indexOf(null)
  }
  get near() {
    return !this.duel && this.drop !== undefined && Math.abs(this.hero.x - this.drop.x) < 1.45
  }
  private get pace() {
    return this.rush ? 0.44 : this.surge > 0 ? 0.48 : 1
  }
  imminent(f: Fighter) {
    return f.move === 'wind' && f.length - f.time <= parryWindow * this.pace
  }
  get incoming() {
    let next: Fighter | undefined
    for (const f of this.foes) {
      if (!f.hp || f.move !== 'wind' || Math.abs(this.hero.z - f.z) > f.width) continue
      if (!next || f.length - f.time < next.length - next.time) next = f
    }
    return next
  }
  // The one rule that beats the boss on screen.
  private get counsel() {
    if (!this.duel || !this.wardenWins) return this.leader!.boss!.cue
    return this.wardenWins === 1 ? 'WARDEN   ·   HE CHANGES SIDES' : 'WARDEN   ·   WATCH FOR THE RETURN'
  }
  get hint() {
    if (this.offer || !this.hero.hp) return ''
    if (this.entrance > 0 && this.leader) return this.counsel
    if (this.grip && this.slamTarget?.echo) return 'K  REPLAY IMPACT   ·   J  THROW'
    if (this.grip)
      return this.slamTarget ? 'K  SMASH INTO FIXTURE   ·   J  THROW' : 'J  THROW   ·   K  WALL SLAM'
    if (this.capture)
      return this.escapeReady ? 'SPACE  BREAK FREE' : this.hero.time < 0.45 ? 'WAIT FOR THE FLASH' : ''
    if (this.wind > 4.1 && !this.rush) return 'HIT TO HEAL'
    if (this.leader?.feint) return 'FEINT   ·   WAIT FOR THE SECOND FLASH'
    if (this.armed && this.armTime < 3.5) return 'J  SWING   ·   K  THROW'
    if (this.rush) return this.rush === 1 ? 'J  FINISH   ·   K  SWEEP' : 'AIM   +   J  /  K     ×' + this.rush
    const next = this.incoming
    if (next?.threat === 'snare') {
      if (this.mastery.step < 3) return 'GOLD   ·   STEP UP OR DOWN'
    } else if (next?.threat === 'break') {
      if (this.mastery.slip < 3) return 'VIOLET   ·   SPACE TO SLIP'
    } else if (next && (next.committed || this.wave === 2 || next.read) && this.mastery.parry < 3)
      return 'L  PARRY ON RED'
    if (this.field && this.field.age < 0 && Math.abs(this.hero.x - this.field.x) < this.field.radius)
      return (this.field.fire ? 'FIRE' : 'STEAM') + '   ·   MOVE CLEAR'
    if (this.hero.strain >= this.hero.limit * 0.65) return 'GUARD WEAK   ·   SPACE TO SLIP'
    if (this.canChase) return 'J  CHASE    ·    BACK + J  REVERSE'
    if (this.opening > 0) return 'OPENING   ·   PUNCH OR KICK'
    const arm = this.reachable
    if (this.grabbable && this.wave >= 4) return 'E  GRAB'
    if (arm) return 'E  ' + (this.armed ? 'SWAP FOR ' : 'PICK UP ') + arsenal[arm.kind].name.toUpperCase()
    if (this.duel) return this.leader ? this.counsel : ''
    if (this.phaseTime > 0 && this.leader?.hp)
      return this.leader.boss?.name === 'The Double'
        ? 'THE DOUBLE   ·   REVERSED ORDER'
        : this.leader.role === 'tank'
          ? 'THE BUTCHER   ·   WATCH THE SECOND SWING'
          : this.leader.role === 'counter'
            ? 'THE COLLECTOR   ·   NOW HE FAKES THE QUICK CUT'
            : 'THE BAKSU   ·   LISTEN FOR THE BELLS'
    if (this.wind > 0) return 'HIT TO HEAL'
    if (this.leader?.hp) return this.counsel
    if (this.drop && this.near) {
      if (this.swapping) return 'REPLACE  1  /  2    ·    E  CANCEL'
      return (
        'E  ' +
        (this.freePocket >= 0 ? 'TAKE ' : 'SWAP FOR ') +
        items[this.drop.item] +
        '   ·   ' +
        uses[this.drop.item]
      )
    }
    if (this.next)
      return this.drop && this.hero.x < this.drop.x ? items[this.drop.item] + '   →' : 'MOVE RIGHT   →'
    if (this.wave === 1)
      return this.clock < 3 ? 'A D  MOVE     HOLD J  PUNCH     K  KICK' : 'KICK INTO THE MACHINE'
    if (this.wave === 2) return 'L  HOLD TO GUARD   ·   TAP ON RED'
    if (this.wave === 3 && this.foes.some((f) => f.hp && f.role === 'tank')) return 'K  BREAK HIS GUARD'
    if (this.wave === 4 && this.clock < 6) return 'HIT, THEN E TO GRAB'
    if (this.director.crush && this.clock < 5) return 'THE CRUSH   ·   KEEP THEM ON ONE SIDE'
    if (this.circuit && this.street.fixtures.some((f) => f.echo && Math.abs(this.hero.x - f.x) < 4.7))
      return 'THROW INTO THE GLOW   ·   +12 HEAT'
    if (this.collected) return '1  /  2   USE POCKET'
    if (zoneAt(this.hero.x) === 3 && this.clock < 2) return 'SLICK FLOOR   ·   LONGER LAUNCHES'
    return ''
  }
  private resumeWalk() {
    this.next = Math.max(this.next, this.hero.x + 0.85)
    if (this.boundary - this.next < 11) this.next = this.boundary
    this.right = this.next
  }
  private challenger() {
    // Cut the previous lap's finishers into a short, learnable attack string.
    const sequence: Threat[] = []
    for (const cut of this.previous) {
      if (!cut) continue
      const move = signature(cut.frames.at(-1)!.move)
      if (move && move !== sequence.at(-1)) sequence.push(move)
      if (sequence.length === 4) break
    }
    for (const move of ['drive', 'break', 'snare'] as const)
      if (sequence.length < 3 && !sequence.includes(move)) sequence.push(move)
    return double(sequence, this.circuit)
  }
  private advance(returning = false) {
    this.wave++
    this.clock = 0
    this.nextField = 2.5
    this.drop = undefined
    this.swapping = false
    this.next = 0
    const x = this.hero.x
    this.left = x - (this.wave >= 3 ? 4.65 : 2.7)
    this.right = Math.min(x + 6.2, this.boundary - 7.5)
    this.director.begin(this.wave, returning, this.rival)
    this.rival = returning ? this.challenger() : undefined
    this.rest = 0
    this.phaseTime = 0
    this.leader = undefined
    if (this.director.boss) {
      const boss = this.director.boss
      // Each forward lap of the roster brings him back tougher. The Double already scales by circuit.
      const growth = boss.name === 'The Double' ? 0 : 0.2 * Math.floor((this.wave - 1) / 15)
      this.spawnLeader(boss, 4.35, Math.round(boss.hp * (1 + growth)))
      return
    }
    const crush = this.director.crush
    if (crush) this.say('The crush', 1.2)
    const front = this.wave === 2 || crush ? 3 : 2
    const opening = this.wave === 1 || returning
    const first = opening ? x + 3.25 : Math.min(x + 4.8, this.right - (front - 1) * spacing)
    for (let i = 0; i < front; i++) {
      this.spawn(first + i * (opening ? 1.23 : spacing), i % 2 ? 0.38 : -0.31)
    }
    if (!opening && this.wave >= 3) this.spawn(this.left, -0.31)
    if (crush) this.spawn(this.left + spacing, 0.38)
    // From the third wave about half the fights leave a weapon on the floor ahead.
    const roll = hash(this.street.seed + this.wave * 71)
    const stock = armory[this.area.name] ?? armory['지하']
    if (this.wave >= 3 && roll % 100 < 45 && this.arms.length < 3) {
      const kind = stock[(roll >>> 7) % stock.length]
      const at = clamp(x + 1.6 + ((roll >>> 11) % 16) / 10, this.left + 0.4, this.right - 0.4)
      this.arms.push({ kind, uses: arsenal[kind].uses, x: at, z: (((roll >>> 17) % 11) - 5) / 10 })
    }
  }
  private spawnLeader(boss: Boss, distance: number, hp: number) {
    this.leader = this.spawn(this.hero.x + distance, -0.12, boss)
    this.leader.hp = this.leader.max = hp
    this.leader.start('arrive', boss.role === 'tank' ? 1.02 : 0.76)
    this.emit('phase', this.leader)
    // A named boss stops the corridor for his card. The Double needs no introduction.
    if (boss.name === 'The Double') this.say(boss.name, 1.2)
    else this.freeze = this.entrance = 1.15
  }
  // Through the nearest door on one side, or from off screen when there is none.
  private breachSpawn(side: number, role?: Enemy) {
    const h = this.hero
    const entry = this.street.breach(h.x, this.left, this.right, side)
    const behind = h.x - this.left >= 4 && (side === -1 || this.right - h.x < 4)
    const foe = this.spawn(entry?.x ?? h.x + (behind ? -5.4 : 5.4), behind ? 0.42 : -0.38, undefined, role)
    if (entry !== undefined) {
      const { sound, duration, lead } = entrances[entry.wall]!
      foe.start('enter', lead + duration + 0.175)
      foe.entry = entry.wall
      foe.z = backEdge
      this.emit(sound, foe)
    }
    return foe
  }
  private spawn(x: number, z: number, boss?: Boss, deployed?: Enemy) {
    const role = boss?.role ?? deployed ?? this.director.deploy()
    const promoted = !boss && this.zone === hotel && this.director.order % 3 === 1
    const foe = new Fighter(
      promoted ? promotion(this.wave) : role,
      clamp(x, this.left, this.right),
      z,
      this.wave,
    )
    foe.boss = boss
    // A crush sends numbers, not quality.
    if (!boss && this.director.crush) foe.hp = foe.max = Math.ceil(foe.max * 0.55)
    if (boss === warden) foe.rematch = this.wardenWins
    foe.order = this.director.order
    if (!boss) {
      // Use the least represented wardrobe for this role. A seeded offset breaks ties.
      const count = [0, 0, 0, 0]
      for (const other of this.foes) if (other.hp && other.role === role && !other.boss) count[other.variant]++
      const start = hash(this.wave * 47 + foe.order + this.street.seed) % count.length
      foe.variant = start
      for (let i = 1; i < count.length; i++) {
        const option = (start + i) % count.length
        if (count[option] < count[foe.variant]) foe.variant = option
      }
    }
    // Once per encounter an understudy remembers how this district's last fight ended.
    const cut = this.previous[this.zone]
    if (cut && ((!boss && foe.order === 1) || boss?.name === 'The Double')) {
      const last = signature(cut.frames.at(-1)!.move)
      if (last === 'break') foe.anticipates = 'kick'
      if (last === 'strike' || last === 'drive') foe.anticipates = 'punch'
    }
    foe.threat = this.director.plan(foe)
    foe.cooldown = 0.18
    foe.travel = this.foes.length * 0.48
    foe.dir = x < this.hero.x ? 1 : -1
    this.foes.push(foe)
    return foe
  }
  private breakAt(f: Fixture, dir: number) {
    f.broken = true
    if (!this.rush) this.heat = Math.min(100, this.heat + 7)
    const kind = objects[f.type][2]
    this.cue({ kind, x: f.x, y: 1.15, z: -0.87, dir })
    // The material is what the player sees, so it alone decides the effect: sparks stun, glass cuts,
    // wood feeds the crowd's heat.
    if (kind === 'electric') {
      for (const enemy of this.foes) if (enemy.hp && Math.abs(f.x - enemy.x) < 3.8) enemy.start('hurt', 1.22)
      this.say('Stunned')
    } else if (kind === 'glass') {
      for (const enemy of this.foes)
        if (enemy.hp && Math.abs(f.x - enemy.x) < 2.7)
          this.hurt(enemy, 18, Math.sign(enemy.x - f.x) || dir, 'collision')
      this.say('Shatter')
    } else {
      this.heat = Math.min(100, this.heat + 25)
      this.say('Splintered')
    }
    this.shake = 1.05
    this.freeze = Math.max(this.freeze, 0.05)
  }
  private crash(f: Fighter) {
    const dir = Math.sign(f.vx)
    const obj = this.street.target(f.x, dir, 0.4, true)
    if (!obj) return
    if (obj.echo) {
      obj.echo = false
      this.cue({ kind: 'resonance', x: obj.x, y: 1.15, z: -0.87, dir })
      this.say('Reprise   +12 heat')
      this.heat = Math.min(100, this.heat + 12)
      for (const other of this.foes)
        if (
          other !== f &&
          other.hp &&
          other.move !== 'arrive' &&
          other.move !== 'enter' &&
          Math.abs(other.x - obj.x) < 2.55
        )
          this.hurt(other, 24, Math.sign(other.x - obj.x) || dir, 'collision')
    } else this.breakAt(obj, dir)
    if (f.hp) {
      this.hurt(f, 24, dir, 'light')
      if (f.hp) f.length = ['speaker', 'hose', 'panel', 'screens'].includes(obj.type) ? 1.22 : 0.65
    }
    f.vx = -dir * 2
    f.launch = Math.min(0.16, f.launch)
    f.slammed = true
    f.chain = 0
  }
  get grabbable() {
    const h = this.hero
    if (
      this.armed ||
      this.grip ||
      this.capture ||
      this.rush ||
      this.pursuit ||
      this.active ||
      h.move === 'hurt' ||
      h.move === 'dash'
    )
      return
    return this.foes.find(
      (f) =>
        f.hp > 0 &&
        Math.abs(f.x - h.x) < 1.62 &&
        Math.abs(f.z - h.z) < 1 &&
        (f.move === 'stagger' ||
          (!f.boss &&
            !f.wallTime &&
            (f.role !== 'tank' || f.move === 'recover') &&
            ((f.move === 'hurt' && !f.launch) || f.move === 'recover'))),
    )
  }
  get slamTarget() {
    if (!this.grip) return
    return this.street.target(this.hero.x, this.aim || this.hero.dir, 1.75, true)
  }
  get reachable() {
    const h = this.hero
    let best: Loose | undefined
    for (const a of this.arms)
      if (Math.abs(a.x - h.x) < 1.1 && Math.abs(a.z - h.z) < 0.75 && (!best || Math.abs(a.x - h.x) < Math.abs(best.x - h.x)))
        best = a
    return best
  }
  private interact() {
    const h = this.hero
    if (this.near) {
      this.loot()
      return
    }
    const target = this.grabbable
    const arm = !target && this.reachable
    if (arm) {
      this.arms.splice(this.arms.indexOf(arm), 1)
      if (this.armed) this.arms.push({ ...this.armed, x: h.x, z: h.z })
      this.armed = { kind: arm.kind, uses: arm.uses }
      this.wielded = arm.kind
      this.armTime = 0
      this.emit('pickup')
      this.say(arsenal[arm.kind].name, 0.74)
      return
    }
    if (target) {
      this.grip = target
      this.launched = undefined
      h.dir = Math.sign(target.x - h.x) || h.dir
      h.vx = target.vx = target.launch = target.chain = 0
      target.dir = -h.dir
      target.z = h.z
      target.x = h.x + h.dir * 0.72
      h.start('clinch', 0.84)
      target.start('held', 0.84)
      this.emit('grip', target)
      return
    }
    if (this.inCombat && this.nearest()) h.start('miss', 0.28)
  }
  private castOff(dir: number, wall: boolean) {
    const h = this.hero,
      f = this.grip!
    const fixture = wall && this.slamTarget
    this.grip = undefined
    h.dir = dir
    h.start(wall ? 'brace' : 'toss', 0.32)
    this.immune = 0.22
    f.x = clamp(fixture ? fixture.x : h.x + dir * 0.81, this.left, this.right)
    f.z = h.z
    this.hurt(f, wall ? 32 : 38, dir, 'collision')
    f.vx = dir * (wall ? 1.2 : 14)
    f.chain = wall ? 0 : 3
    f.wallTime = wall ? 0.18 : 0
    this.emit('throw')
    if (wall) this.emit('palm', f, 1.1 + (this.clock % 0.4), dir)
    this.heat = Math.min(100, this.heat + 7)
  }
  private collision(f: Fighter, dt: number) {
    f.wallTime = Math.max(0, f.wallTime - dt)
    f.z += ((backEdge - f.z) * dt) / (f.wallTime + dt)
    if (f.wallTime > 0) return
    if (!this.street.openings.some((d) => Math.abs(f.x - d.x) < entrances[d.wall]!.width / 2 + 0.5)) {
      if (f.x >= 0) this.street.fractures[bayIndex(Math.floor(f.x / bay))] = f.x
      this.scars.push({ x: f.x, y: 1.08 })
      if (this.scars.length > 10) this.scars.shift()
    }
    this.emit('slam', f)
    this.shake = 1.1
    this.freeze = 0.09
    this.crash(f)
    if (!f.slammed) {
      if (f.hp) this.hurt(f, 19, -f.dir, 'collision')
      f.slammed = true
      f.launch = 0.21
      f.vx = f.dir * 1.8
      if (f.hp) f.length = 0.65
    }
    if (f.hp && this.trained.has('리바운드')) this.launched = f
  }
  private environment(dt: number) {
    const h = this.hero
    if (!this.inCombat || !h.hp) {
      this.field = undefined
      return
    }
    // A fight can straddle two districts. Once marked, the patch stays on its original floor.
    if (!this.field) {
      const zone = zoneAt(h.x)
      if ((zone !== 5 && zone !== 6) || (this.nextField -= dt) > 0) return
      const fire = zone === 6
      const radius = fire ? 1.18 : 0.84
      const start = Math.floor(h.x / sectorLength) * sectorLength
      // Keep the edge markers just inside the seam between wall sets.
      const left = Math.max(this.left, start + 0.1) + radius
      const right = Math.min(this.right, start + sectorLength - 0.1) - radius
      if (left > right) return
      this.field = {
        id: ++this.fieldId,
        x: clamp(h.x, left, right),
        age: -fieldWarning,
        fire,
        radius,
        duration: fire ? 1.85 : 0.48,
      }
      this.emit('warning')
    }
    const patch = this.field
    patch.age += dt
    if (patch.age < 0) return
    if (patch.age < dt) this.cue({ kind: 'vent', x: patch.x, y: 0, z: 0, dir: 1 })
    for (const f of this.foes)
      if (f.hp && f.hazard !== patch.id && Math.abs(f.x - patch.x) < patch.radius && f.move !== 'held') {
        f.hazard = patch.id
        this.hurt(f, patch.fire ? 21 : 30, Math.sign(f.x - patch.x) || 1, 'collision')
      }
    if (
      h.hazard !== patch.id &&
      Math.abs(h.x - patch.x) < patch.radius &&
      this.immune <= 0 &&
      !this.capture &&
      !this.grip &&
      h.move !== 'hurt'
    ) {
      h.hazard = patch.id
      this.damage(patch.fire ? 9 : 12, Math.sign(h.x - patch.x) || 1, false)
    }
    if (patch.age > patch.duration) {
      this.field = undefined
      this.nextField = Math.max(1.85, 4.4 - this.circuit * 0.52)
    }
  }
  private loot(i = this.freePocket) {
    if (!this.drop || !this.near) return
    if (i < 0) {
      this.swapping = !this.swapping
      return
    }
    this.swapping = false
    const { item } = this.drop
    this.pockets[i] = { item, charges: item === 3 ? 3 : 1 }
    this.collected = { ...this.drop, slot: i, age: 0 }
    this.drop = undefined
    this.emit('pickup')
    this.say(items[item], 0.74)
  }
  private use(slot: number) {
    const p = this.pockets[slot]
    if (this.swapping && this.near) return this.loot(slot)
    if (!p) return
    this.collected = undefined
    const h = this.hero
    if (p.item === 0) {
      if (h.hp === h.max && !this.bleed) {
        this.say('Full health')
        return
      }
      h.hp = Math.min(h.max, h.hp + 35)
      this.bleed = 0
    }
    if (p.item === 1) this.wraps += 8
    if (p.item === 2) this.surge += 8
    if (p.item === 3) {
      if (!this.inCombat) return
      // Blinded men reel open like a broken guard: no armor, easy to grab, and the next blow is a punish.
      for (const f of this.foes)
        if (f.hp > 0 && f !== this.grip && !f.launch && !f.wallTime && f.move !== 'arrive' && Math.abs(h.x - f.x) < 4.7) {
          f.start('stagger', f.boss ? 0.7 : 1.5)
          f.vx = Math.sign(f.x - h.x) * 1.1
          f.chain = 0
          f.flash = 0.14
        }
      this.opening = 0.9
      this.freeze = Math.max(this.freeze, 0.07)
      if (!this.armed && (h.move === 'idle' || h.move === 'guard')) h.start('flash', 0.4)
    }
    this.say(p.item === 3 ? 'Flash!' : items[p.item])
    this.emit((['mend', 'wrap', 'surge', 'flash'] as const)[p.item])
    if (!--p.charges) this.pockets[slot] = null
  }
  private nearest(direction = 0) {
    let best: Fighter | undefined
    let d = Infinity
    for (const f of this.foes) {
      const dx = f.x - this.hero.x
      const dz = Math.abs(f.z - this.hero.z)
      if (!f.hp || direction * dx < -0.16) continue
      const v = Math.abs(dx) + dz * 0.35
      if (v < d) {
        d = v
        best = f
      }
    }
    return best
  }
  private scatter(x: number, length: number) {
    for (const other of this.foes) {
      if (!other.hp || other.boss || other.move !== 'idle' || Math.abs(other.x - x) > 4.2) continue
      other.start('backoff', length + (other.order % 3) * 0.11)
    }
  }
  private hurt(f: Fighter, amount: number, dir: number, hit: Hit) {
    const phase = f.enraged
    const kill = f.hp <= amount
    const big = hit === 'launch' || hit === 'collision' || kill
    const armored = hit === 'armor' && !kill
    f.hp = Math.max(0, f.hp - amount)
    f.bodyHit = this.hero.move === 'jab' || this.hero.move === 'knee' || this.hero.move === 'lift'
    f.flash = big ? 0.082 : 0.052
    if (f.hp && !phase && f.enraged) {
      this.say(f.boss!.name + '  /  II', 1)
      this.phaseTime = 1.25
      this.emit('phase', f)
    }
    if (!armored) {
      const slick = zoneAt(f.x) === 3
      f.vx = dir * (big ? (slick ? 10.7 : 8) : 2.05) * (f.role === 'tank' ? 0.61 : 1)
      f.slammed = false
      f.dir = -dir
      f.start(kill ? 'down' : 'hurt', big ? 0.56 : 0.31)
      f.launch = f.launchDuration = big ? (slick ? 0.44 : 0.35) : 0
      f.chain = big && hit !== 'collision' ? 1 : 0
    }
    if (f.hp && hit !== 'collision') {
      f.strain +=
        armored ? 8 : big ? 34 : this.deliberate ? 25 : 14
      if (f.strain >= f.limit && !f.committed && !big) {
        f.strain = 0
        f.start('stagger', f.boss ? 0.78 : 1.05)
        f.vx = dir * 1.2
        f.launch = f.chain = 0
        this.emit('stagger', f)
      }
    }
    if (f.hp && !phase && f.enraged && !f.wallTime) {
      f.start('arrive', 0.52)
      f.launch = f.chain = f.cooldown = f.strain = 0
      f.vx = -f.dir * 9
      f.attacks = 0
      f.second = false
      this.director.pressure()
    }
    if (kill) {
      this.kills++
      this.remember(f, dir, hit)
      if (f.role === 'wolf' && !f.boss && hash(this.street.seed + this.kills * 29) % 2 && this.arms.length < 4)
        this.arms.push({ kind: 'sashimi', uses: 6, x: clamp(f.x, this.left + 0.4, this.right - 0.4), z: f.z })
      this.emit('scuff', f, 0, dir)
      if (hit === 'collision' || f.boss || this.executing || this.combo >= 5)
        this.scatter(f.x, f.boss ? 0.9 : 0.38)
    }
    if (armored) {
      this.freeze = Math.max(this.freeze, 0.02)
      this.emit('thud', f, 1.25, dir)
      if (!f.committed) this.say('Armor', 0.32)
      return
    }
    if (this.wind > 0) {
      this.hero.hp = Math.min(this.hero.max, this.hero.hp + 3)
      this.wind = Math.min(this.wind, 4.1)
    }
    this.combo++
    this.longest = Math.max(this.longest, this.combo)
    this.comboTime = 1.55
    if (!this.rush)
      this.heat = Math.min(100, this.heat + (kill ? 6 : hit === 'collision' || this.deliberate ? 4 : 2))
    this.shake = Math.max(this.shake, big ? 1 : 0.43)
    this.freeze = Math.max(this.freeze, (kill ? 0.084 : big ? 0.064 : 0.036) + (f.role === 'tank' ? 0.021 : 0))
    this.emit(big ? 'crack' : 'thud', f, 1.34, dir)
    this.emit(big ? 'gash' : 'blood', f, 1.34, dir)
  }
  private follow(target: Fighter, back: boolean) {
    const h = this.hero
    const side = Math.sign(target.x - h.x) || h.dir
    const reverse = back && (side > 0 ? this.right - target.x : target.x - this.left) > 1
    this.launched = undefined
    this.pursuit = { target, side, reverse }
    this.heavy = this.punish = this.executing = false
    this.streak = h.vx = 0
    h.dir = side
    h.start('chase', reverse ? 0.51 : 0.42, reverse ? 0.225 : 0.158)
    this.active = h.contact
    this.emit('chase')
  }
  private pursue() {
    const h = this.hero
    const { target, side, reverse } = this.pursuit!
    // Intercept the moving opponent. Floor bounds and bodies still take precedence.
    const destination = target.x + side * (reverse ? 0.94 : -0.94)
    const t = clamp(step / (this.active - h.time + step))
    h.x += clamp((destination - h.x) * t, -24 * step, 24 * step)
    h.z += clamp((target.z - h.z) * t, -6 * step, 6 * step)
    if (reverse && (h.x - target.x) * side > 0) h.dir = -side
  }
  private land() {
    const h = this.hero
    if (h.move === 'swing') return this.wield()
    if (h.move === 'hurl') return this.release()
    const chase = h.move === 'chase'
    const kick = chase || h.move === 'kick' || h.move === 'smash' || h.move === 'knee',
      finisher = kick || h.move === 'lift'
    const rear = h.move === 'rear'
    const charged = this.rush > 0
    const final = this.rush === 1
    const reach = charged ? (kick ? 2.24 : 1.95) : kick || rear ? 1.72 : stats.hero.reach
    const contacts = this.foes.filter((f) => {
      const dx = (f.x - h.x) * h.dir
      return f.hp && f.move !== 'arrive' && dx >= -0.16 && dx <= reach && Math.abs(f.z - h.z) <= 0.91
    })
    if (!contacts.length) {
      if (kick) {
        const obj = this.street.target(h.x, h.dir, reach)
        if (obj) {
          if (obj.cracked) this.breakAt(obj, h.dir)
          else {
            obj.cracked = true
            this.cue({ kind: 'fracture', x: obj.x, y: 1.15, z: -0.87, dir: h.dir })
            this.freeze = 0.044
          }
        }
      }
      h.length += kick ? 0.17 : 0.09
      h.vx = h.dir * (kick ? 3.5 : 1.8)
      this.streak = 0
      return
    }
    if (chase || (final && !kick) || (!finisher && !this.wraps)) {
      contacts.sort((a, b) => Math.abs(a.x - h.x) - Math.abs(b.x - h.x))
      contacts.length = 1
    }
    let dmg = 16
    if (rear) dmg = 27
    else if (chase) dmg = 42
    else if (this.punish) dmg = 57
    else if (this.executing) dmg = 64
    else if (h.move === 'knee') dmg = 42
    else if (this.heavy) dmg = 51
    else if (kick) dmg = 34
    else if (finisher) dmg = 28
    else if (h.move === 'cross') dmg = 20
    if (charged) dmg = final ? (kick ? 66 : 91) : Math.max(32, dmg)
    const family = kick ? 'kick' : 'punch'
    let hit = false
    for (const f of contacts) {
      if (!charged && f.read === family) continue
      if (!charged && f.committed) {
        this.hurt(f, 4, h.dir, 'armor')
        continue
      }
      const read = f.anticipates === family && f.move === 'idle'
      f.anticipates = undefined
      if (!charged && !this.punish && !rear && !this.wraps && (read || this.director.evade(f, kick))) {
        if (read) this.say('Remembered')
        f.read = family
        f.start('weave', 0.21)
        f.cooldown = f.boss ? 0.88 : 1.28
        f.vx = -f.dir * 1.2
        this.emit('evade', f)
        continue
      }
      hit = true
      // The bouncer eats jabs and uppercuts. A kick, boosted strike or parry breaks his stance.
      const armor =
        !charged &&
        !this.punish &&
        (f.role === 'tank' || (f.role === 'grab' && f.move === 'wind' && f.time > 0.2)) &&
        !kick &&
        !this.wraps &&
        f.move !== 'stagger' &&
        f.move !== 'recover' &&
        f.move !== 'hurt'
      this.hurt(
        f,
        armor
          ? 5
          : Math.round(dmg * (this.wraps ? 1.5 : 1) * (charged && f.boss ? 0.72 : 1)),
        h.dir,
        armor ? 'armor' : final || finisher || this.punish || rear ? 'launch' : 'light',
      )
    }
    if (!hit) return
    if (charged) {
      this.rush--
      if (final) {
        this.emit('finish', contacts[0], 1.3, h.dir)
        this.freeze = 0.115
        this.immune = 0.33
      }
    }
    if (rear && this.trained.has('백비트')) {
      this.heat = Math.min(100, this.heat + 12)
      const f = contacts[0]
      if (f.hp && !f.committed && f.move !== 'arrive') f.start('stagger', 0.94)
    }
    if (!chase && (finisher || this.punish)) {
      for (const f of contacts) {
        if (!f.hp || !f.launch || f.move !== 'hurt') continue
        if (!this.launched || Math.abs(f.x - h.x) < Math.abs(this.launched.x - h.x)) this.launched = f
      }
    }
    if (chase) {
      const f = contacts[0]
      const reverse = this.pursuit!.side !== h.dir
      f.vx = h.dir * 11.8
      if (f.launch) f.chain = 3
      this.freeze = 0.09
      if (this.trained.has('끈질김')) {
        this.dodge = this.winded = 0
        this.opening = 0.7
      }
      if (reverse) this.say('Switchback')
      this.emit('finish', f, 1.34, h.dir)
    } else if (this.punish) {
      this.emit('counter', contacts[0], 1.32, h.dir)
      this.freeze = 0.09
    } else if (this.executing && !final) {
      this.freeze = 0.124
      this.emit('finish', contacts[0], 1.3, h.dir)
    }
    if (this.heavy && this.trained.has('여진')) {
      for (const f of this.foes)
        if (f.hp && (f.x - h.x) * h.dir < -0.16 && Math.abs(f.x - h.x) < 2.7) this.hurt(f, 31, -h.dir, 'launch')
    }
    if (this.wraps && !--this.wraps) {
      this.say('Wraps torn')
      this.emit('break')
    }
  }
  private wield() {
    const h = this.hero,
      held = this.armed!,
      spec = arsenal[held.kind]
    const charged = this.rush > 0
    const contacts = this.foes
      .filter((f) => {
        const dx = (f.x - h.x) * h.dir
        return f.hp && f.move !== 'arrive' && dx >= -0.16 && dx <= spec.reach && Math.abs(f.z - h.z) <= 0.91
      })
      .sort((a, b) => Math.abs(a.x - h.x) - Math.abs(b.x - h.x))
      .slice(0, spec.sweep)
    if (!contacts.length) {
      const obj = this.street.target(h.x, h.dir, spec.reach)
      if (obj) {
        this.breakAt(obj, h.dir)
        this.wearArm()
      } else h.length += 0.08
      return
    }
    let hit = false
    for (const f of contacts) {
      // A weapon cannot stop a committed attack. Slip it, parry it, or throw.
      if (!charged && f.committed) {
        this.hurt(f, 4, h.dir, 'armor')
        continue
      }
      hit = true
      const armor =
        !charged &&
        !spec.crush &&
        (f.role === 'tank' || (f.role === 'grab' && f.move === 'wind' && f.time > 0.2)) &&
        f.move !== 'stagger' &&
        f.move !== 'recover' &&
        f.move !== 'hurt'
      const heavy = h.second || this.punish || charged || held.kind === 'soju'
      const dmg = spec.damage * (this.punish ? 1.9 : 1) * (charged ? (f.boss ? 1.15 : 1.6) : 1)
      this.hurt(f, armor ? 6 : Math.round(dmg), h.dir, armor ? 'armor' : heavy ? 'launch' : 'light')
      if (armor) continue
      this.emit(spec.sound, f, 1.3, h.dir)
      if (held.kind === 'sashimi') this.emit('cut', f, 1.34, h.dir)
    }
    if (!hit) return
    if (this.punish) {
      this.emit('counter', contacts[0], 1.32, h.dir)
      this.freeze = 0.09
    }
    if (charged && !--this.rush) {
      this.emit('finish', contacts[0], 1.3, h.dir)
      this.freeze = 0.115
      this.immune = 0.33
    }
    this.wearArm()
  }
  private wearArm(cost = 1) {
    const held = this.armed!
    if ((held.uses -= cost) > 0) return
    this.armed = undefined
    const h = this.hero
    this.cue({ kind: 'snap', x: h.x + h.dir * 0.7, y: 1.2, z: h.z, dir: h.dir, arm: held.kind })
    this.say(held.kind === 'soju' ? 'Shattered' : arsenal[held.kind].name + ' 부서짐', 0.7)
  }
  private release() {
    const h = this.hero,
      held = this.armed!
    this.armed = undefined
    this.flying = { ...held, x: h.x + h.dir * 0.55, y: 1.32, z: h.z, vx: h.dir * 15, dir: h.dir, age: 0 }
    this.emit('throw')
  }
  // A thrown weapon breaks whatever windup it meets, then lies where it fell, worn by the throw.
  private fly(dt: number) {
    const w = this.flying
    if (!w) return
    w.age += dt
    w.x += w.vx * dt
    w.y = Math.max(0.12, 1.32 - 1.1 * w.age * w.age)
    const spec = arsenal[w.kind]
    const f = this.foes.find(
      (f) => f.hp && f.move !== 'arrive' && Math.abs(f.x - w.x) < 0.5 && Math.abs(f.z - w.z) < 0.6,
    )
    if (f) {
      this.hurt(f, spec.thrown, w.dir, 'launch')
      this.emit(spec.sound, f, 1.3, w.dir)
      if (w.kind === 'sashimi') this.emit('cut', f, 1.34, w.dir)
      this.settle(w, f.x - w.dir * 0.45)
    } else if (w.age > 0.85 || w.x < this.left - 0.5 || w.x > this.right + 0.5) this.settle(w, w.x)
  }
  private settle(w: Flight, x: number) {
    this.flying = undefined
    const uses = w.kind === 'soju' ? 0 : w.uses - 2
    if (uses <= 0) {
      this.cue({ kind: 'snap', x, y: Math.max(0.3, w.y), z: w.z, dir: w.dir, arm: w.kind })
      return
    }
    this.arms.push({ kind: w.kind, uses, x: clamp(x, this.left + 0.4, this.right - 0.4), z: w.z })
  }
  private disarm(dir: number) {
    const held = this.armed
    if (!held) return
    this.armed = undefined
    const h = this.hero
    this.arms.push({ ...held, x: clamp(h.x - dir * 0.9, this.left + 0.4, this.right - 0.4), z: h.z })
    this.say('Disarmed', 0.6)
  }
  private attack(kick: boolean, dir: number, tap: boolean, target?: Fighter) {
    this.deliberate = tap && this.streak > 0 && this.link > 0
    const h = this.hero
    if (this.armed) {
      if (dir) h.dir = dir
      else if (target && Math.abs(target.x - h.x) < 3.4) h.dir = Math.sign(target.x - h.x) || h.dir
      this.launched = undefined
      this.punish = this.opening > 0
      this.opening = 0
      this.heavy = this.executing = false
      if (kick) {
        h.start('hurl', 0.34, 0.12)
        this.active = h.contact
        this.streak = 0
      } else {
        const spec = arsenal[this.armed.kind]
        // Every second swing in a string comes back the other way and knocks men down.
        h.second = this.streak === 1 && this.link > 0
        h.start('swing', spec.time, spec.contact)
        this.active = h.contact
        this.link = 0.53
        this.streak = h.second ? 0 : 1
        const dx = target ? Math.abs(target.x - h.x) : Infinity
        if (dx < 2.6) {
          h.z += clamp(target!.z - h.z, -0.28, 0.28)
          h.vx = h.dir * clamp((dx - spec.reach * 0.7) * 12, -1, 5)
        } else h.vx = h.dir * 1.4
      }
      this.emit('swing')
      return
    }
    const dx = target ? target.x - h.x : Infinity
    if (
      !this.rush &&
      kick &&
      dir &&
      (dir === -h.dir || (this.turned > 0 && dir === h.dir)) &&
      target &&
      Math.abs(dx) < 1.95 &&
      h.move !== 'dash'
    ) {
      this.turned = 0
      h.dir = dir
      h.z += clamp(target.z - h.z, -0.36, 0.36)
      h.start('rear', 0.28)
      this.streak = 0
      this.heavy = this.punish = this.executing = false
      this.active = h.contact
      this.emit('swing')
      return
    }
    if (dir) h.dir = dir
    else if (Math.abs(dx) < 3.4) h.dir = Math.sign(dx) || h.dir
    this.launched = undefined
    this.punish = this.opening > 0
    this.opening = 0
    this.director.read(kick)
    this.heavy = kick && this.streak === 2
    if (target && Math.abs(dx) < 2.3) h.z += clamp(target.z - h.z, -0.28, 0.28)
    const airborne = h.move === 'dash'
    this.executing =
      !!target &&
      Math.abs(dx) < 1.6 &&
      target.hp <= Math.min(55, target.max * 0.42) &&
      (kick || this.streak === 2)
    if (airborne || this.executing) {
      const nearProp = this.street.target(h.x, h.dir, 2.65)
      h.start(airborne || nearProp ? 'knee' : 'smash', 0.4)
      h.vx = h.dir * (airborne ? 12 : 4)
      this.active = h.contact
      this.streak = 0
      this.emit('swing')
      return
    }
    const lift = !kick && (this.streak === 2 || this.punish || this.rush === 1)
    h.start(
      kick ? 'kick' : lift ? 'lift' : this.streak ? 'cross' : 'jab',
      kick ? 0.468 : lift ? (tap ? 0.37 : 0.56) : 0.214,
    )
    this.active = h.contact
    this.link = 0.53
    this.streak = kick || lift ? 0 : this.streak + 1
    if (target && Math.abs(dx) < 2.3) {
      h.vx = h.dir * clamp((Math.abs(dx) - 0.95) * 15, -1, this.rush ? 10 : kick ? 6 : 5)
    } else h.vx = h.dir * (kick ? 4 : 1.4)
    this.emit('swing')
  }
  private control(i: Input) {
    const h = this.hero
    this.aim = Math.sign(i.x)
    if (this.offer) {
      h.walk(i.x * step * 1.05, 0)
      return
    }
    if (!this.near) this.swapping = false
    if (this.capture) {
      const foe = this.capture
      const escaped = i.take('dash') && this.escapeReady
      if (foe.move !== 'hold' || escaped || h.time >= h.length) {
        this.capture = undefined
        h.start('idle')
        if (escaped) {
          this.hurt(foe, 34, -foe.dir, 'launch')
          this.immune = 0.45
          this.say('Breakout')
        } else if (foe.move === 'hold') this.strike(foe, true)
      }
      return
    }
    if (i.take('one')) this.use(0)
    if (i.take('two')) this.use(1)
    if (this.grip) {
      if (this.grip.move !== 'held' || !this.grip.hp) {
        this.grip = undefined
        h.start('idle')
      } else {
        const dir = Math.sign(i.x) || h.dir
        if (i.take('kick') || i.z < -0.55) this.castOff(dir, true)
        else if (i.take('jab') || i.take('loot') || h.time >= h.length) this.castOff(dir, false)
        return
      }
    }
    if (h.length && h.time >= h.length) {
      if (h.move === 'rear') h.dir = -h.dir
      h.start('idle')
    }
    if (h.move === 'hurt') {
      if (!this.trained.has('회복') || h.time < 0.06 || !i.take('guard')) return
      h.start('guard')
      h.vx = 0
    }
    if (h.move === 'rise') {
      if (!i.buffer.size && (h.time < 0.4 || (!i.held.size && !i.x && !i.z))) return
      h.start('idle')
    }
    if (h.move === 'miss') return
    const dx = i.buffer.has('kick') && i.kickDir ? i.kickDir : Math.sign(i.x)
    if (!this.active && !this.rush && i.take('loot')) {
      this.interact()
      if (this.grip || this.inCombat) return
    }
    if (!this.rush && this.heat >= 100 && i.take('rush') && this.nearest()) {
      this.pursuit = this.launched = undefined
      this.active = 0
      this.heat = 0
      this.rush = 3
      this.rushTime = 3.25
      this.cutIn = !this.rushUsed || this.wind > 0 ? 0.4 : 0
      this.freeze = this.cutIn || 0.12
      this.rushUsed = true
      this.immune = 0.45
      this.streak = 0
      this.scatter(h.x, 0.55)
      h.start('guard')
      this.emit('charge')
      return
    }
    if (this.dodge <= 0 && i.take('dash')) {
      this.pursuit = this.launched = undefined
      this.active = 0
      h.start('dash', 0.195)
      const incoming = this.foes.find((f) => this.imminent(f) && Math.abs(f.z - h.z) <= f.width)
      h.dir = dx || (incoming && Math.sign(incoming.x - h.x)) || h.dir
      h.stumbled = this.winded > 0
      const slip = this.foes.find(
        (f) =>
          !h.stumbled &&
          !f.feint &&
          this.imminent(f) &&
          (f.x - h.x) * h.dir > 0 &&
          Math.abs(f.x - h.x) <= f.range &&
          Math.abs(f.z - h.z) <= f.width,
      )
      if (slip) {
        // A confirmed slip must beat this strike even when slow motion stretches its windup.
        slip.start('strike', 0.19)
        slip.second = true
        slip.vx = slip.dir * clamp((Math.abs(slip.x - h.x) - 1.26) * 16, 0, 24)
        if (this.trained.has('더블 타임')) this.comboTime = 2.25
        this.opening = 0.87
        this.say('Perfect slip')
        if (slip.threat === 'break') this.mastery.slip++
        this.heat = Math.min(100, this.heat + 17)
        this.surge = Math.max(0.68, this.surge)
        this.emit('slip')
      }
      h.vx = 0
      this.dodge = slip && this.trained.has('더블 타임') ? 0 : slip ? 0.48 : 0.74
      this.winded = slip || !this.inCombat ? 0 : recovery
      if (h.stumbled) {
        this.say('Winded', 0.5)
        this.emit('scuff', h, 0)
      } else {
        this.immune = 0.235
        this.emit('dash')
      }
    }
    if (h.move === 'dash') {
      if (this.trained.has('플라잉 니') && !this.armed && !h.stumbled && i.take('jab')) {
        this.attack(true, h.dir, true, this.nearest(h.dir))
        return
      }
      h.x += step * h.dir * (h.stumbled ? 3.2 : 10.8)
      h.z += i.z * step * 3.2
      return
    }
    const blocking = i.buffer.has('guard') || i.held.has('guard')
    if (!this.rush && !blocking && !this.armed && this.canChase && i.take('jab')) {
      this.follow(this.launched!, (i.jabDir || dx) * h.dir < 0)
      return
    }
    if (this.pursuit) this.pursue()
    if (this.active && h.time >= this.active) {
      this.active = 0
      this.land()
      this.pursuit = undefined
    }
    const free = h.move === 'idle' || h.move === 'guard'
    if (
      !free &&
      (this.active || (!blocking && h.time < h.length * (h.move === 'kick' || h.move === 'lift' ? 0.83 : 0.7)))
    )
      return
    if (blocking) {
      this.launched = undefined
      i.take('guard')
      if (h.move !== 'guard') {
        h.start('guard')
        if (this.guard <= 0) {
          this.guard = 0.34
          this.emit('swing', h, 0.9)
        } else h.time = parryWindow + step
      }
      const foe = this.nearest()
      if (foe) h.dir = Math.sign(foe.x - h.x) || h.dir
      return
    }
    if (h.move === 'guard' && h.time < parryWindow) return
    if (h.move === 'guard') h.start('idle')
    const room = dx > 0 ? this.right - h.x : h.x - this.left
    const kick = i.take('kick')
    const tap = kick || i.take('jab')
    if (tap || (free && this.rush !== 1 && i.held.has('jab'))) {
      // Pressing into a dead end shouldn't lock attacks away from the fight.
      const direction = tap && !kick && i.jabDir ? i.jabDir : dx
      const ahead = this.nearest(direction)
      const aim = !ahead && room < stats.hero.reach ? 0 : direction
      const target = aim === direction ? ahead : this.nearest()
      if (
        tap ||
        (target && Math.abs(h.x - target.x) < (this.rush ? 2 : 1.59) && Math.abs(h.z - target.z) < 1.15)
      ) {
        this.attack(kick, aim, tap, target)
        return
      }
    }
    if (!free) return
    if (dx && room > 0) {
      if (dx !== h.dir) this.turned = 0.115
      h.dir = dx
    } else {
      const f = this.nearest()
      if (f && (room === 0 || Math.abs(f.x - h.x) < 2.5)) h.dir = Math.sign(f.x - h.x) || h.dir
    }
    h.walk(i.x * step * stats.hero.speed, i.z * step * 3.25)
  }
  // Windup and contact must both measure from the fighter in front.
  // The Butcher's charge goes through whoever stands in it, his own crew included.
  private plow(f: Fighter) {
    for (const o of this.foes) {
      if (o === f || !o.hp || o.launch || o.move === 'enter' || o.move === 'held') continue
      if (Math.abs(o.x - f.x) > 0.62 || Math.abs(o.z - f.z) > f.width) continue
      this.hurt(o, 34, f.dir, 'collision')
      o.vx = f.dir * 11
      this.emit('domino', o)
    }
  }
  private strikeTarget(f: Fighter) {
    const h = this.hero
    return this.grip?.move === 'held' && f.threat !== 'break' && f.threat !== 'snare' && (f.x - h.x) * h.dir > 0
      ? this.grip
      : h
  }
  private windup(f: Fighter, duration: number, real = false) {
    f.start('wind', duration)
    f.laneStart = this.hero.z
    f.feint = !real && f.boss?.name === 'The Collector' && f.threat === (f.enraged ? 'strike' : 'drive')
    if (f.feint) this.director.hold(duration + this.returnBeat)
    if (f.committed) f.laneEnd = f.x + f.dir * f.range
    this.emit(f.threat === 'break' ? 'breaker' : f.threat === 'snare' ? 'snare' : 'danger', f)
    if (f.boss?.name === 'The Baksu') this.emit('bell', f)
  }
  // The pause shortens on each rematch, but always leaves a full parry window.
  private get returnBeat() {
    return Math.max(0.33, 0.46 - Math.floor(this.wave / 15) * 0.05)
  }
  private followUp(f: Fighter, threat: Threat, duration: number) {
    f.second = true
    f.threat = threat
    f.dir = Math.sign(this.hero.x - f.x) || f.dir
    this.windup(f, duration)
  }
  private strike(f: Fighter, throwing = false) {
    const h = this.hero,
      a = stats[f.role]
    const target = this.strikeTarget(f)
    const dist = (target.x - f.x) * f.dir
    const caught = f.baited && h.move === 'guard' && h.time > parryWindow
    f.start('strike', 0.19)
    this.emit('swing', f)
    if (
      this.capture ||
      this.immune > 0 ||
      dist < -0.16 ||
      dist > f.reach ||
      (f.threat !== 'strike' && (target.x - f.laneEnd) * f.dir > 0) ||
      Math.abs(target.z - f.z) > f.width
    ) {
      if (
        f.threat === 'snare' && target === h &&
        Math.abs(h.z - f.laneStart) > 0.18 && Math.abs(h.z - f.z) > f.width
      ) this.mastery.step++
      return
    }
    if (target !== h) {
      this.castOff(h.dir, false)
      this.say('Intercept')
      return
    }
    let guard = h.move === 'guard' && f.threat !== 'break' && f.threat !== 'snare'
    if (caught) {
      guard = false
      this.say('Feint', 0.5)
    }
    if (guard && h.time <= parryWindow) {
      h.strain = 0
      if (this.trained.has('방향 전환')) h.hp = Math.min(h.max, h.hp + 6)
      h.dir = -f.dir
      h.start('cross', 0.23)
      h.time = 0.078
      if (this.aim && this.trained.has('방향 전환') && this.aim !== h.dir) {
        h.dir = this.aim
        f.x = clamp(h.x + h.dir * 0.8, this.left, this.right)
      }
      this.hurt(f, 46, h.dir, 'launch')
      if (f.hp) this.launched = f
      this.immune = 0.38
      this.heat = Math.min(100, this.heat + 24)
      this.freeze = 0.105
      this.emit('counter')
      this.say('Reversal')
      this.mastery.parry++
      return
    }
    this.pursuit = this.launched = undefined
    if (guard) {
      this.guardDrain = 1.2
      h.strain += f.threat === 'drive' ? 25 : 17
      if (h.strain >= h.limit) {
        guard = false
        h.strain = 0
        this.say('Guard broken')
        this.emit('stagger')
      }
    }
    if (
      f.role === 'grab' &&
      f.threat !== 'drive' &&
      f.threat !== 'break' &&
      !throwing &&
      !this.capture &&
      !this.grip
    ) {
      this.capture = f
      this.disarm(f.dir)
      f.x = clamp(h.x - f.dir * 0.77, this.left, this.right)
      f.z = h.z
      h.dir = -f.dir
      f.start('hold', 1.05)
      h.start('caught', 1.05)
      h.vx = this.active = 0
      this.emit('grip', f)
      return
    }
    const dmg = Math.ceil(
      (a.damage + (f.threat === 'break' ? 8 : f.threat === 'drive' ? 4 : 0) + this.director.damageBonus) *
        (guard ? 0.23 : 1),
    )
    this.damage(dmg, f.dir, guard, f.role === 'wolf' || bladed.has(f.boss?.name ?? ''))
  }
  private damage(dmg: number, dir: number, guard: boolean, blade = false) {
    const h = this.hero
    if (blade && !guard) {
      if (!this.bleed) this.say('Bleeding  ·  First aid stops it', 0.9)
      this.bleed = Math.min(6, this.bleed + 3.6)
    }
    if (this.grip) {
      if (this.grip.move === 'held') this.grip.start('recover', 0.28)
      this.grip = undefined
    }
    this.pursuit = this.launched = undefined
    if (!guard && (dmg >= 18 || h.hp <= dmg)) this.disarm(dir)
    h.hp = Math.max(0, h.hp - dmg)
    h.bodyHit = !blade && dmg < 17
    this.wear += dmg
    this.director.pressure()
    const rising = !this.revived && h.hp <= 12
    if (rising) {
      this.scatter(h.x, 0.94)
      this.revived = true
      this.wind = 5
      h.hp = Math.max(12, h.hp)
      this.heat = 100
      this.say('Second wind', 1.1)
      this.emit('wind')
    }
    this.combo = 0
    this.immune = this.wind > 4.9 ? 1.1 : 0.46
    this.shake = guard ? 0.34 : 0.86
    this.freeze = guard ? 0.03 : 0.066
    this.active = 0
    h.vx = dir * (guard ? 3.1 : 6.5)
    this.emit(guard ? 'thud' : 'hurt', h, 1.44, dir)
    if (!guard) this.emit(blade ? 'cut' : 'blood', h, 1.44, dir)
    if (!guard || !h.hp) {
      h.dir = -dir
      h.start(h.hp ? 'hurt' : 'down', 0.22)
      h.flash = 0.083
    }
    if (rising) h.start('rise', 0.78)
    if (!h.hp) {
      this.rush = 0
      this.scatter(h.x, 1.3)
      this.callTime = 0
      this.emit('fall')
    }
  }
  private brain(f: Fighter, dt: number) {
    const h = this.hero,
      a = stats[f.role]
    f.tick(dt)
    if (f.wallTime > 0 && h.hp) {
      this.collision(f, dt)
      return
    }
    if (f.move === 'held' && f === this.grip) return
    if (f.move !== 'hurt') f.strain = Math.max(0, f.strain - 5 * dt)
    if (f.launch && !f.slammed && h.hp) this.crash(f)
    if (f.chain && f.launch && h.hp) {
      for (const other of this.foes) {
        if (
          f === other ||
          !other.hp ||
          other.move === 'held' ||
          other.move === 'enter' ||
          other.launch ||
          Math.abs(f.x - other.x) > 0.74 ||
          Math.abs(f.z - other.z) > 0.86 ||
          (other.x - f.x) * f.vx < 0
        )
          continue
        const links = f.chain
        const dir = Math.sign(f.vx)
        this.hurt(other, this.trained.has('연쇄 반응') ? 37 : 29, dir, 'collision')
        other.chain = links - 1
        other.vx = dir * (this.trained.has('연쇄 반응') ? 12 : 9)
        f.chain = 0
        this.emit('domino', other)
        if (this.trained.has('연쇄 반응')) this.heat = Math.min(100, this.heat + 8)
        break
      }
    }
    if (!f.hp) return
    if (!h.hp) {
      if (f.move === 'backoff' && f.time < f.length) f.walk(-f.dir * dt * 0.46, 0)
      else if (f.move !== 'idle' && f.time >= f.length) f.start('idle')
      return
    }
    if (f.move === 'arrive') {
      if (f.time < f.length) return
      f.start('idle')
      f.threat =
        f.rematch || f.boss?.name === 'The Double'
          ? this.director.plan(f)
          : f.enraged
            ? f.role === 'grab'
              ? 'snare'
              : f.role === 'tank'
                ? 'break'
                : 'drive'
            : this.director.plan(f)
    }
    if (f.move === 'hold') return
    if (f.move === 'weave') {
      if (f.time >= f.length) {
        f.threat = 'strike'
        f.dir = Math.sign(h.x - f.x) || f.dir
        f.vx = f.dir * clamp((Math.abs(h.x - f.x) - 0.95) * 13, 0, 10)
        f.second = true
        this.windup(f, f.enraged ? 0.3 : 0.35)
      }
      return
    }
    if (f.move === 'backoff' && f.time < f.length) {
      f.walk(-f.dir * dt * 1.6, 0)
      return
    }
    if (f.move === 'flank') {
      f.walk(f.dir * dt * 5.1, dt * (f.z > 0.3 ? -1 : 1))
      if (f.time >= f.length || (h.x - f.x) * f.dir < -0.98) {
        f.start('idle')
        f.threat = f.enraged ? 'drive' : this.director.plan(f)
        f.dir = Math.sign(h.x - f.x) || f.dir
      }
      return
    }
    if (f.move === 'enter' && f.time < f.length) {
      f.z = backEdge + (f.time / f.length) * 0.61
      return
    }
    if (f.move === 'wind') {
      if (!f.feint && f.committed && f.length - f.time < 0.17) {
        const travel = (f.laneEnd - f.x) * f.dir - f.reach
        if (travel > 0) f.walk(f.dir * Math.min(travel, dt * 12), 0)
        if (travel > 0 && f.boss?.name === 'The Butcher') this.plow(f)
      }
      if (f.time >= f.length) {
        if (f.feint) {
          // Hold the cut. A guard raised for the fake stays open for the real one.
          this.emit('feint', f)
          this.windup(f, this.returnBeat, true)
          f.baited = h.move === 'guard'
        } else this.strike(f)
      }
      return
    }
    if (f.move === 'strike') {
      if (f.time >= f.length) {
        if (f.boss?.name === 'The Double' && f.enraged && !f.second && Math.abs(f.x - h.x) < 3.3) {
          const next = this.director.plan(f)
          f.attacks++
          this.followUp(f, next, next === 'break' || next === 'snare' ? 0.69 : 0.42)
        } else if (f.rematch && !f.second && Math.abs(f.x - h.x) < 3.3) {
          if (f.rematch >= 2 && (f.enraged || f.attacks % 2 === 0)) {
            this.followUp(f, f.threat === 'snare' ? 'break' : 'snare', Math.max(0.61, 0.84 - 0.04 * f.rematch))
          } else {
            f.second = true
            f.start('flank', 0.69)
            this.emit('dash', f)
          }
        } else if (f.enraged && f.role === 'tank' && !f.second && Math.abs(f.x - h.x) < 3.25) {
          // On returns the Butcher alternates a second charge with a delayed overhead.
          if (this.wave > 15 && f.threat === 'drive') this.followUp(f, 'break', 0.74)
          else this.followUp(f, 'drive', 0.51)
        } else if (f.enraged && f.role === 'wolf' && !f.second) {
          f.dir = Math.sign(h.x - f.x) || f.dir
          f.second = true
          f.start('flank', 0.65)
          this.emit('dash', f)
        } else if ((f.role === 'wolf' || f.role === 'counter') && !f.second) {
          f.second = true
          f.threat = 'strike'
          this.windup(f, f.boss && !f.enraged ? 0.46 : 0.32)
        } else {
          f.start('recover', f.threat === 'break' ? 0.92 : f.role === 'tank' ? 0.88 : 0.45)
          f.second = false
        }
      }
      return
    }
    if (f.move !== 'idle') {
      if (f.time < f.length) {
        if (f.move === 'recover' && f.role === 'suit' && f.time < 0.26) f.walk(-f.dir * dt * 1.42, 0)
        return
      }
      if (f.move === 'recover' && f.boss && f.role === 'wolf' && Math.abs(f.x - h.x) < 2) {
        f.start('flank', 0.67)
        return
      }
      f.start('idle')
      f.threat = this.director.plan(f)
    }
    const target = this.strikeTarget(f)
    const x = target.x - f.x,
      z = target.z - f.z
    f.dir = Math.sign(x) || f.dir
    const lone = this.director.empty && this.foes.every((o) => o === f || !o.hp)
    const pace =
      this.director.tempo + Math.min(0.28, f.rematch * 0.07) + (lone && !f.boss && this.wave > 1 ? 0.18 : 0)
    if (
      !f.stumbled &&
      !f.boss &&
      !lone &&
      f.role !== 'tank' &&
      this.fallen.some((b) => Math.abs(b.x - f.x) < 0.54 && Math.abs(b.z - f.z) < 0.29)
    ) {
      f.stumbled = true
      f.walk(0, (f.z > 0 ? -1 : 1) * 0.17)
      f.start('recover', 0.19)
      return
    }
    if (
      (f.role === 'rush' ||
        (f.role === 'wolf' && f.enraged) ||
        (f.role === 'grab' && !f.boss && this.wave > 4)) &&
      f.threat === 'strike' &&
      !f.circled &&
      Math.abs(x) < 2.4 &&
      this.foes.some((o) => o !== f && o.hp && (o.x - h.x) * x < 0)
    ) {
      f.circled = true
      f.start('flank', 0.69)
      this.emit('dash', f)
      return
    }
    const reach =
      f.threat === 'snare' ? 3.55 : f.threat === 'strike' ? a.reach : f.threat === 'drive' ? 2.46 : 2.85
    if (Math.abs(x) < reach && Math.abs(z) < (f.threat === 'snare' ? 0.29 : 0.54)) {
      const duration =
        f.threat === 'snare'
          ? Math.max(0.71, 1.03 - this.circuit * 0.07)
          : f.threat === 'strike'
            ? Math.max(0.32, a.wind / pace)
            : (f.threat === 'break' ? 0.83 : 0.65) - (f.enraged ? 0.1 : 0) - 0.18 * (pace - 1)
      if (!this.capture && this.director.commit(f, duration)) {
        f.attacks++
        f.second = false
        this.windup(f, duration)
      }
    } else {
      const d = a.speed * dt * pace
      f.walk(clamp(x - f.dir * (a.reach - 0.16), -d, d), clamp(z, -d * 0.65, d * 0.65))
    }
  }
  private line: Fighter[] = []
  private packed = [0]
  private separate() {
    const h = this.hero
    const { line, packed } = this
    // Tiny active crowd. Stable insertion preserves spawn order on ties, hero last.
    let count = 0,
      pivot = 0
    for (let i = 0; i <= this.foes.length; i++) {
      const f = this.foes[i] ?? h
      if (f !== h && !f.hp) continue
      let j = count++
      while (j && line[j - 1].x > f.x) {
        line[j] = line[j - 1]
        j--
      }
      line[j] = f
      if (f === h) pivot = j
    }
    if (line.length > count) line.length = count
    if (count === 1) return line
    // Packed offsets tell us how much floor each side needs, even under sustained knockback.
    for (let j = 1; j < line.length; j++) {
      const a = line[j - 1],
        b = line[j]
      const pass =
        a.move === 'flank' ||
        b.move === 'flank' ||
        a.move === 'enter' ||
        b.move === 'enter' ||
        ((a === h || b === h) && (h.move === 'dash' || this.crossing || Math.abs(a.z - b.z) >= 0.68))
      packed[j] = packed[j - 1] + (pass ? 0 : spacing)
    }
    const last = line.length - 1
    h.x = clamp(h.x, this.left + packed[pivot], this.right - (packed[last] - packed[pivot]))
    for (let j = pivot - 1; j >= 0; j--) {
      const hi = line[j + 1].x - (packed[j + 1] - packed[j])
      line[j].x = clamp(line[j].x, this.left + packed[j], hi)
    }
    for (let j = pivot + 1; j <= last; j++) {
      const lo = line[j - 1].x + (packed[j] - packed[j - 1])
      line[j].x = Math.min(this.right - (packed[last] - packed[j]), Math.max(line[j].x, lo))
    }
    return line
  }
  private frameFight(line: Fighter[]) {
    const h = this.hero
    const last = line.length - 1
    // Center a pincer, otherwise leave room on the side of the approaching fighters.
    let look = 0
    if (!last) look = 1.42
    else if (line[0] === h) look = clamp((line[1].x - h.x) * 0.44, 0.86, 1.9)
    else if (line[last] === h) look = -clamp((h.x - line[last - 1].x) * 0.44, 0.86, 1.9)
    const wide = last > 2 ? -0.06 : last === 1 ? 0.032 : 0
    this.zoom += (1 + wide - this.zoom) * 0.021
    this.camera += clamp(
      (h.x + look - this.camera) * (this.rest > 0 && this.rest < 0.4 ? 0.026 : 0.054),
      -0.1,
      0.1,
    )
  }
  tick(i: Input) {
    if (this.offer && i.choice !== undefined) this.choose(i.choice)
    i.choice = undefined
    this.beat = (this.beat + step * 2) % 1
    if (this.hero.hp && !this.offer) this.elapsed += step
    this.phaseTime -= step
    this.street.tick(step, this.farthest)
    this.recordStep()
    this.shake *= 0.9
    if (this.freeze > 0) {
      this.freeze -= step
      this.cutIn = Math.max(0, this.cutIn - step)
      this.entrance = Math.max(0, this.entrance - step)
      return
    }
    const h = this.hero
    h.tick(step)
    this.clock += step
    const baksu = this.leader?.hp && this.leader.enraged && this.leader.boss?.name === 'The Baksu'
    // On returns the lit intervals shorten. Bell and windup stay synchronized.
    this.darkClock = baksu ? this.darkClock + step : 0
    const dark = !!baksu && this.darkClock % Math.max(4.5, 6 - Math.floor((this.wave - 1) / 15) * 0.5) < 2.6
    if (dark && !this.dark) this.emit('bell', this.leader)
    this.dark = dark
    this.callTime -= step
    if ((this.guardDrain -= step) <= 0) h.strain = Math.max(0, h.strain - 18 * step)
    this.dodge -= step
    this.winded -= step
    this.turned -= step
    this.guard -= step
    this.immune -= step
    if (!this.offer && this.surge > 0) this.surge = Math.max(0, this.surge - step)
    if (this.rush && (this.rushTime -= step) <= 0) this.rush = 0
    if (this.next && !this.duel) this.rest += step
    if (this.opening > 0) this.opening = Math.max(0, this.opening - step)
    if (!this.offer && this.wind > 0) this.wind = Math.max(0, this.wind - step)
    if (this.bleed > 0 && h.hp && !this.offer) {
      const drops = Math.floor(this.bleed / 0.3)
      this.bleed = Math.max(0, this.bleed - step)
      if (Math.floor(this.bleed / 0.3) !== drops) {
        this.emit('drip', h, 0)
        // A point every other drop. A cut never finishes the fight by itself.
        if (drops % 2 && h.hp > 1) h.hp--
      }
    }
    if (this.collected && (this.collected.age += step) >= 3) this.collected = undefined
    this.armTime += step
    if ((this.comboTime -= step) < 0) this.combo = 0
    if ((this.link -= step) < 0) this.streak = 0
    if (this.launched && !this.canChase) this.launched = undefined
    if (h.hp) this.control(i)
    i.tick()
    h.x = clamp(h.x, this.left, this.right)
    h.z = clamp(h.z, backEdge, 0.85)
    const dt = step * this.pace
    this.environment(dt)
    this.director.tick(dt)
    this.street.animateDoors(dt)
    for (const f of this.foes) this.brain(f, dt)
    this.fly(dt)
    const line = this.separate()
    this.frameFight(line)
    const prev = h.travel
    for (const f of line) f.finishWalk()
    if (Math.floor(h.travel / 0.95) !== Math.floor(prev / 0.95)) this.emit('step', h, 0)
    if (Math.floor(h.travel / 0.475) !== Math.floor(prev / 0.475)) this.emit('print', h, 0)
    const returning = h.x >= this.boundary
    this.farthest = Math.max(this.farthest, h.x)
    for (let j = this.foes.length - 1; j >= 0; j--) {
      const f = this.foes[j]
      if (!f.hp && f.time > 0.84) {
        this.foes.splice(j, 1)
        // A fallen actor is scenery. Cull by distance, and merge overlapping piles.
        const old = this.fallen.findIndex((b) => Math.abs(b.x - f.x) < 0.85 && Math.abs(b.z - f.z) < 0.41)
        if (old >= 0) this.fallen.splice(old, 1)
        this.fallen.push(f)
        this.emit('pool', f, 0)
        if (this.fallen.length > 16) this.fallen.shift()
      }
    }
    for (let j = this.fallen.length - 1; j >= 0; j--)
      if (Math.abs(this.fallen[j].x - this.camera) > 14) this.fallen.splice(j, 1)
    for (let j = this.arms.length - 1; j >= 0; j--)
      if (Math.abs(this.arms[j].x - this.camera) > 14) this.arms.splice(j, 1)
    if (!h.hp) return
    const count = line.length - 1
    if (this.offer) return
    if (this.duel) {
      if (this.leader?.hp && this.leader.enraged && !this.released) {
        // Hurt, the Warden throws the cells open. Each rematch lets out one more.
        this.released = true
        this.say('Cells open', 0.9)
        for (let i = 0; i < 2 + Math.min(2, this.wardenWins); i++) this.breachSpawn(i % 2 ? -1 : 1, 'rush').inmate = true
      }
      if (count === 0) {
        this.duel = false
        const { health, heal } = this.wardenPrize
        this.wardenWins++
        h.max += health
        h.hp = Math.min(h.max, h.hp + heal)
        this.say(this.learn() + (health ? '   최대 HP +' + health : ''), 1.35)
        this.checkpoint += sectorLength
        this.resumeWalk()
        this.emit('go')
      }
      return
    }
    const side = this.leader?.hp && !this.leader.enraged ? 0 : this.director.reinforce(count, this.zone === 1)
    if (side) this.breachSpawn(side)
    else if (this.director.empty && !count && !this.next) {
      this.next = this.farthest + 4.4
      this.resumeWalk()
      this.rush = 0
      this.rest = 0
      if (this.wave % 2 === 0 || this.wave === 1 || this.wave % 5 === 0) {
        const reward =
          this.wave % 4 === 0 || (this.zone === 1 && h.hp < h.max * 0.6) ? 0 : 1 + ((this.wave - 1) % 3)
        this.drop = { x: this.farthest + 2, item: reward }
      }
      if (this.zone === hotel) {
        this.wraps += 3
        this.heat = Math.min(100, this.heat + 10)
      }
      this.emit('go')
    } else if (this.next && h.x >= this.next) {
      if (returning) {
        this.checkpoint = Math.floor(this.farthest) + sectorLength
        this.previous = this.memories
        this.memories = []
        this.played = -1
        this.film = []
        this.projection = undefined
        this.advance(true)
        this.emit('rewind')
        this.say(['Again', 'You were here', 'It remembers', 'Still here'][Math.min(3, this.circuit - 1)], 1.65)
      } else if (this.farthest >= this.checkpoint) {
        i.buffer.clear()
        this.offer = true
        this.drop = undefined
        this.swapping = false
        this.right = this.next + 1.35
        this.rush = 0
        h.start('idle')
        h.vx = this.active = 0
        this.pursuit = undefined
      } else this.advance()
    }
  }
}
