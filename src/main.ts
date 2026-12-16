import { Reel, type Cut } from './replay'
import { district, techniques, sectorLength } from './corridor'
import { Input, Run, step, clamp, items, uses, arsenal, type Action } from './fight'
import { Graphics } from './graphics'
import { Scene } from './scene'
import { Tween } from './tween'
import { drawable } from './animation'
import { Gore } from './gore'
import type { Boss } from './director'
import { Sound } from './sound'
import tigerArt from '../assets/art/tiger.webp'
import rewardsArt from '../assets/art/choices.webp'

const el = (id: string) => document.getElementById(id)!
const stage = el('stage') as HTMLCanvasElement
const menu = el('menu'),
  start = el('start'),
  hud = el('hud'),
  manual = el('manual'),
  panel = el('break')
const sound = new Sound()
const input = new Input()
const reel = new Reel()
const tween = new Tween()
const film = el('film') as HTMLInputElement
let replay: { movie: ReturnType<Reel['play']>; view: Scene; paused: boolean; slow: number } | undefined
let speed = 0
const keys = new Set<string>()
const coarse = matchMedia('(pointer:coarse)').matches
const reduced = matchMedia('(prefers-reduced-motion:reduce)').matches
const storage = 'the-corridor.distance'
const learned = 'the-corridor.mastery'
let recordAtStart = 0
const clock = (seconds: number) =>
  Math.floor(seconds / 60) + ':' + String(Math.floor(seconds) % 60).padStart(2, '0')
let best = 0
try {
  best = Number(localStorage.getItem(storage)) || 0
} catch {}
const label = (id: string, s: string) => {
  const node = el(id)
  if (node.textContent !== s) node.textContent = s
}
label('best', best + ' m')
const portraits = import.meta.glob<string>('../assets/art/portraits/*.webp', {
  eager: true,
  query: '?url',
  import: 'default',
})
const callKr: Record<string, string> = {
    'The Collector': '수금원', 'The Butcher': '마장동 정육점', 'The Baksu': '박수무당', 'The Warden': '간수',
    'The Double': '분신', 'Second wind': '재기의 바람', 'Last fall': '마지막 추락', 'Treated': '치료됨',
    'The crush': '인파 압박', 'Stunned': '기절', 'Shatter': '산산조각', 'Splintered': '조각남',
    'Full health': '체력 최대', 'Flash!': '섬광!', 'Armor': '방어구', 'Remembered': '기억함',
    'Switchback': '방향 전환', 'Wraps torn': '붕대 찢어짐', 'Disarmed': '무장 해제', 'Breakout': '탈출',
    'Perfect slip': '완벽한 회피', 'Winded': '숨 고름', 'Intercept': '요격', 'Feint': '페인트',
    'Reversal': '반격', 'Guard broken': '가드 붕괴', 'Bleeding  ·  First aid stops it': '출혈 · 응급처치로 멈춥니다',
  }
  const bossKr = (name: string) => callKr[name.replace(/  \/  II$/, '')] !== undefined && name.replace(/  \/  II$/, '') === name
    ? callKr[name]
    : name.replace(/  \/  II$/, '') in callKr
      ? callKr[name.replace(/  \/  II$/, '')] + '  /  II'
      : name
const cards: Record<Exclude<Boss['name'], 'The Double'>, [string, string]> = {
  'The Collector': ['collector', '수금원'],
  'The Butcher': ['butcher', '마장동 정육점'],
  'The Baksu': ['baksu', '박수무당'],
  'The Warden': ['warden', '간수'],
}
const blood = 'the-corridor.blood'
try {
  Gore.enabled = localStorage.getItem(blood) !== 'off'
} catch {}
function paintGore() {
  el('gore').setAttribute('aria-pressed', String(Gore.enabled))
  el('gore').querySelector('b')!.textContent = Gore.enabled ? 'On' : 'Off'
}
paintGore()
type State = 'menu' | 'intro' | 'fight' | 'pause' | 'dead' | 'replay'
let state: State = 'menu'
let run: Run, scene: Scene
// Dev builds expose the live run to the console for art and balance checks.
if (import.meta.env.DEV) Object.assign(globalThis, { corridor: { run: () => run, scene: () => scene } })
let previous = 0,
  accum = 0,
  intro = 0,
  frame = 0,
  held = 0,
  loading = false
function status(message = '') {
  el('status').hidden = !message
  label('status', message)
}
function save() {
  if (!run) return
  best = Math.max(best, Math.floor(run.farthest))
  label('best', best + ' m')
  try {
    localStorage.setItem(storage, String(best))
    localStorage.setItem(learned, JSON.stringify(run.mastery))
  } catch {}
}
// The controls sheet shows the bindings of the device in hand, row for row with its actions.
// Touch buttons carry their action's name, so only the rest need a binding.
const legend = {
  keys: [['WASD', 'Arrows'], ['J', 'Click'], ['K', 'Shift'], ['L', 'Right click'], ['Space'], ['E'], ['F'], ['1', '2'], ['Esc', 'M']],
  pad: [['Stick'], ['X'], ['Y'], ['RB'], ['A'], ['B'], ['RT'], ['LB', 'LT'], ['Start']],
  touch: [['Stick'], [], [], [], [], [], [], ['Tap item'], ['Top right']],
}
let device: keyof typeof legend = coarse ? 'touch' : 'keys'
function useDevice(next: keyof typeof legend) {
  if (device === next) return
  device = next
  const pad = device === 'pad'
  doors.forEach((b, i) => (b.querySelector('kbd')!.textContent = pad ? ['X', 'Y', 'B'][i] : String(i + 1)))
  el('skip').querySelector('kbd')!.textContent = pad ? 'A' : '0'
  start.querySelector('kbd')!.textContent = pad ? 'A' : 'Enter'
  if (!manual.hidden) bind()
}
function bind() {
  const rows = legend[device]
  el('keys')
    .querySelectorAll('dd')
    .forEach((dd, i) =>
      dd.replaceChildren(
        ...rows[i].map((name) => Object.assign(document.createElement('kbd'), { textContent: name })),
      ),
    )
}
function controls() {
  if (loading) return
  if (manual.hidden) bind()
  manual.hidden = !manual.hidden
  for (const node of [menu, panel, el('tools')]) node.inert = !manual.hidden
  if (!manual.hidden) manual.querySelector('button')!.focus({ preventScroll: true })
  else (state === 'menu' ? start : el('resume')).focus({ preventScroll: true })
}
// Presses share one replay input. Each physical control owns only its own hold.
const holds = new Map<string | number, Action>()
function press(source: string | number, action: Action) {
  holds.set(source, action)
  input.press(action, horizontal())
}
function release(source: string | number, disconnect = false) {
  const action = holds.get(source)
  if (!action) return
  holds.delete(source)
  for (const held of holds.values()) if (held === action) return
  input.held.delete(action)
  if (disconnect) input.buffer.delete(action)
}
function resetInput() {
  holds.clear()
  keys.clear()
  input.clear()
  stickX = stickZ = 0
  el('stick').firstElementChild!.removeAttribute('style')
}
function pick(index: number) {
  if (state === 'fight' && run.offer && !loading) input.choice = index
}
const doors = ['회복', '기술', '도전'].map((name, i) => {
  const button = document.createElement('button')
  button.innerHTML = `<i></i><kbd>${i + 1}</kbd><strong>${name}</strong><b></b><span></span>`
  button.onclick = () => pick(i)
  el('doors').append(button)
  return button
})
el('skip').onclick = () => pick(-1)
function route() {
  const h = run.hero
  label('checkpoint', run.checkpoint + ' m   /   ' + run.area.name + '   ·   ' + h.hp + ' / ' + h.max + ' HP')
  const { health, heal } = run.wardenPrize
  const rewards = [
    h.hp === h.max
      ? ['강철 붕대', '12번의 공격이 더 강해지고 방어와 회피를 뚫습니다.']
      : ['응급처치', '체력을 ' + Math.min(55, h.max - h.hp) + ' 회복합니다.'],
    run.lesson,
    [
      run.wardenWins ? 'Warden · ' + (run.wardenWins + 1) : 'The Warden',
      '승리 보상 ' + run.lesson[0] + (health ? ', 최대 HP +' + health : '') + ', 체력 ' + heal + ' 회복.',
    ],
  ]
  doors.forEach((button, i) => {
    if (!i) {
      button.classList.toggle('gloves', h.hp === h.max)
      button.querySelector('strong')!.textContent = h.hp === h.max ? '장비' : '회복'
    }
    button.querySelector('b')!.textContent = rewards[i][0]
    button.querySelector('span')!.textContent = rewards[i][1]
  })
  save()
}
function watch(cut: Cut = 'last') {
  if (loading || !manual.hidden || !(state === 'pause' || state === 'dead') || !reel.frames) return
  const view = new Scene(scene.g)
  const movie = reel.play((e) => {
    view.impact(e)
    if (
      replay &&
      !replay.slow &&
      (e.kind === 'finish' ||
        e.kind === 'slam' ||
        e.kind === 'wind' ||
        e.kind === 'slip' ||
        e.kind === 'counter')
    )
      replay.slow = e.kind === 'wind' ? 0.72 : 0.34
    sound.impact(e, movie.run)
  }, cut)
  label('reelTitle', cut === 'full' ? '전체 런' : cut === 'best' ? '최고의 교환' : '마지막 교환')
  el('export').hidden = cut === 'full' || !stage.captureStream || !window.MediaRecorder
  replay = { movie, view, paused: false, slow: 0 }
  label('playback', '일시정지')
  film.max = String(movie.length)
  enter('replay')
}
function returnFromReplay() {
  if (state !== 'replay') return
  stopExport(false)
  replay = undefined
  enter(run.hero.hp ? 'pause' : 'dead')
  redrawStill()
}
// Seeking can evict the walls behind the pause screen. Keep a still current
// until the last requested sheet arrives, then stop scheduling frames.
function redrawStill() {
  scene.render(run, 1, 0)
  if (scene.g.streaming) frame = requestAnimationFrame(redrawStill)
}
function enter(s: State) {
  if (!(state === 'intro' && s === 'fight') && !(s === 'intro' && state === 'menu')) resetInput()
  if (s === 'menu' || s === 'pause' || s === 'dead') sound.rest()
  else if (s === 'replay' || state === 'pause') sound.unlock()
  state = s
  el('tools').hidden = s === 'replay'
  el('highlight').hidden = !reel.highlight
  if (s !== 'fight') el('route').hidden = true
  if (s !== 'replay') status()
  el('replays').hidden = !reel.total
  el('cinema').hidden = s !== 'replay'
  panel.hidden = s !== 'pause' && s !== 'dead'
  hud.hidden = s !== 'fight'
  menu.hidden = s !== 'menu' && s !== 'intro'
  menu.inert = s === 'intro'
  menu.classList.toggle('entering', s === 'intro')
  el('pause').hidden = s !== 'fight'
  if (s === 'fight') paintHUD()
  if (s === 'menu' || s === 'replay') el('shade').style.removeProperty('--edge')
  if (!panel.hidden) {
    const dead = s === 'dead'
    label('result', dead ? '넉아웃' : '일시정지')
    panel.classList.toggle('defeat', dead)
    label(
      'record',
      'Wave ' +
        String(run.wave).padStart(2, '0') +
        '    /    ' +
        (dead && Math.floor(run.farthest) > recordAtStart
          ? '새 개인 최고 기록'
          : '최고 거리  ·  ' + Math.max(best, Math.floor(run.farthest)) + ' m'),
    )
    el('highlight').title = '최고의 교환: ' + clock(reel.highlight)
    label('meters', Math.floor(run.farthest) + ' m')
    label('kos', String(run.kills))
    label('combo', String(run.longest))
    label('elapsed', clock(run.elapsed))
    label(
      'skills',
      techniques
        .filter(([name]) => run.trained.has(name))
        .map(([name, tip]) => (dead ? name : name + '  ·  ' + tip))
        .join(dead ? ' / ' : '\n'),
    )
    label('resume', dead ? '다시 도전' : '계속하기')
    save()
    el('resume').focus({ preventScroll: true })
  }
  cancelAnimationFrame(frame)
  previous = accum = 0
  tween.clear()
  if (s === 'fight' || s === 'intro' || s === 'replay') frame = requestAnimationFrame(loop)
}
function pause() {
  if (loading) return
  if (state === 'pause') enter('fight')
  else if (state === 'fight' && run.hero.hp) enter('pause')
}
async function newRun() {
  if (loading || !manual.hidden) return
  sound.unlock()
  loading = true
  try {
    if (!scene) {
      const g = new Graphics(stage)
      const timeout = setTimeout(() => status('복도를 불러오는 중…'), 240)
      try {
        await g.load()
      } finally {
        clearTimeout(timeout)
      }
      scene = new Scene(g)
    }
    status()
    recordAtStart = best
    reel.clear()
    scene.reset()
    const tiger = el('tiger') as HTMLImageElement
    if (!tiger.src) {
      tiger.src = tigerArt
      // Warm the boss cards so the first one never slides in blank.
      for (const url of Object.values(portraits)) new Image().src = url
    }
    const lastFall = run?.defeat
    run = new Run((event) => {
      reel.mark(event, run)
      if (event.kind === 'pickup' && run.collected) {
        const box = bag[run.collected.slot].getBoundingClientRect()
        scene.pocket = {
          x: (box.left + box.width / 2) / innerWidth,
          y: (box.top + box.height / 2) / innerHeight,
        }
      }
      scene.impact(event)
      sound.impact(event, run)
    })
    run.lastFall = lastFall
    chained = 0
    chain.textContent = ''
    try {
      const prior = JSON.parse(localStorage.getItem(learned) ?? '{}')
      for (const key of ['parry', 'slip', 'step'] as const) run.mastery[key] = Number(prior[key]) || 0
    } catch {}
    intro = 0
    sound.play('dash')
    enter(state === 'dead' ? 'fight' : 'intro')
  } catch (e) {
    console.error(e)
    status('복도를 불러올 수 없습니다. 연결과 WebGL 2를 확인하고 다시 시도하세요.')
  } finally {
    loading = false
  }
}
stage.addEventListener('webglcontextlost', (e) => {
  e.preventDefault()
  cancelAnimationFrame(frame)
  if (state === 'replay') {
    stopExport(false)
    replay = undefined
    enter(run.hero.hp ? 'pause' : 'dead')
  }
  if (state === 'fight' || state === 'intro') enter('pause')
  loading = true
  status('그래픽 복구 중…')
})
stage.addEventListener('webglcontextrestored', async () => {
  try {
    const g = new Graphics(stage)
    await g.load()
    scene = new Scene(g)
    if (run) redrawStill()
    status()
    loading = false
  } catch {
    status('그래픽 복구에 실패했습니다. 새로고침 해주세요.')
  }
})

const roomArt = new Image()
const bag = Array.from(document.querySelectorAll<HTMLButtonElement>('.bag button'))
const chain = el('chain')
let chained = 0
// Short chains stay quiet. From ten hits the count grows, heats up every ten and, when the chain
// ends, lingers long enough to read.
function paintChain(combo: number) {
  if (combo === chained) return
  const grew = combo > chained
  const before = Number(chain.dataset.tier)
  chained = combo
  if (combo < 2) {
    if (before) chain.classList.add('over')
    else chain.textContent = ''
    return
  }
  const tier = Math.min(3, Math.floor(combo / 10))
  chain.classList.remove('over')
  chain.dataset.tier = String(tier)
  chain.style.setProperty('--grow', String(clamp((combo - 7) / 26)))
  chain.innerHTML = `<b>${combo}</b> 연타`
  if (!grew || !tier || reduced) return
  const stepped = tier > before
  chain.animate(
    { scale: [stepped ? 1.7 : 1.14 + tier * 0.07, 1] },
    { duration: stepped ? 300 : 130, easing: 'cubic-bezier(.2,.8,.3,1)' },
  )
}
function paintHUD() {
  const h = run.hero
  if (run.offer && el('route').hidden) route()
  el('route').hidden = !run.offer
  el('guard').hidden = h.strain <= 0
  el('guard').style.setProperty('--strain', String(h.strain / h.limit))
  el('guard').classList.toggle('weak', h.strain >= h.limit * 0.65)
  hud.classList.toggle('charged', run.heat >= 100)
  hud.classList.toggle('wind', run.wind > 0)
  const near = run.near
  const free = run.freePocket
  hud.classList.toggle('looting', near)
  hud.classList.toggle('escape', run.escapeReady)
  hud.classList.toggle('down', !h.hp)
  el('tiger').hidden = run.cutIn <= 0
  const rival = el('rival'),
    entering = run.entrance > 0 ? run.leader?.boss : undefined
  if (entering && entering.name !== 'The Double' && rival.hidden) {
    const [file] = cards[entering.name]
    rival.querySelector('img')!.src = portraits[`../assets/art/portraits/${file}.webp`]
    rival.querySelector('strong')!.textContent = bossKr(entering.name)
    rival.querySelector('span')!.textContent = entering.name
  }
  rival.hidden = !entering
  label('hp', String(h.hp))
  label('max', '/ ' + h.max)
  const leader = run.leader
  const boss = el('boss')
  boss.hidden = !leader?.hp
  if (leader?.hp) {
    label('district', (run.duel ? '간수' : bossKr(leader.boss!.name)) + (leader.enraged ? '   /   II' : '   /   I'))
    boss.classList.toggle('phase', leader.enraged)
    boss.style.setProperty('--hp', String(leader.hp / leader.max))
  } else label('district', district(h.x).name + (run.circuit ? '  /  ' + (run.circuit + 1) : ''))
  if (run.farthest > sectorLength * 0.55 && !roomArt.src) {
    roomArt.src = rewardsArt
    el('doors').classList.add('loaded')
  }
  label('distance', Math.floor(run.farthest) + ' m')
  paintChain(run.combo)
  const big = run.call === 'Second wind' || run.call === leader?.boss?.name || run.call.endsWith('  /  II')
  el('call').classList.toggle('small', !big)
  label('call', !run.offer && run.callTime > 0 ? bossKr(run.call) : '')
  label('context', run.grip ? '던지기' : run.swapping ? '취소' : near ? (free >= 0 ? '줍기' : '교체') : '잡기')
  label(
    'power',
    run.rush ? '호랑이 돌진  ×' + run.rush : run.heat >= 100 ? (device === 'touch' ? '돌진 준비됨' : '[' + legend[device][6][0] + '] 호랑이 돌진') : '',
  )
  let hint = run.hint
  if (device === 'pad') {
    hint = hint.replace(/\b(A D|SPACE|J|K|E|L|1  \/  2)\b/g, (key) => padHints[key])
  } else if (device === 'touch') {
    if (hint.startsWith('A D')) hint = 'HOLD PUNCH TO COMBO'
    if (run.swapping) hint = 'TAP A POCKET TO REPLACE   ·   CANCEL'
    else if (run.grip)
      hint = run.slamTarget?.echo ? 'KICK TO REPLAY IMPACT' : 'PUNCH TO THROW   ·   KICK TO SLAM'
    else if (hint.startsWith('L  ')) hint = hint.slice(3)
    else if (hint.startsWith('E  ')) hint = hint.slice(3)
    else
      hint = hint
        .replace('HIT, THEN E TO GRAB', 'HIT, THEN GRAB')
        .replaceAll('SPACE', 'DASH')
        .replace(/\bJ\b/g, 'PUNCH')
        .replace(/\bK\b/g, 'KICK')
        .replace('1  /  2   USE POCKET', 'TAP A POCKET TO USE')
  }
  label('hint', hint)
  label(
    'buff',
    [
      run.wind ? '적중 시 회복' : '',
      run.armed ? arsenal[run.armed.kind].name + '  ·  ' + run.armed.uses : '',
      run.wraps ? run.wraps + ' wrapped hits' : '',
      run.surge > 0 ? Math.ceil(run.surge) + 's surge' : '',
    ]
      .filter(Boolean)
      .join('\n'),
  )
  el('life').style.transform = el('damage').style.transform = 'scaleX(' + h.hp / h.max + ')'
  el('heat').style.transform = 'scaleX(' + (run.rush ? run.rushTime / 3.25 : run.heat / 100) + ')'
  el('shade').style.setProperty(
    '--edge',
    h.flash > 0
      ? '#e02010bb'
      : run.bleed > 0 && Math.sin(run.bleed * 7) > 0
        ? '#8e0a06a8'
        : h.hp < 30
          ? '#9e100871'
          : 'transparent',
  )
  bag.forEach((button, i) => {
    const received = run.collected?.slot === i && run.collected.age < 0.47
    button.classList.toggle('destination', received || (near && (run.swapping || i === free)))
    const p = run.pockets[i],
      key = device + (p ? p.item + '-' + p.charges : 'empty')
    if (button.dataset.value === key) return
    button.dataset.value = key
    button.title = p ? items[p.item] + ' · ' + uses[p.item] : 'Empty pocket'
    button.setAttribute('aria-label', 'Pocket ' + (i + 1) + ' · ' + button.title)
    button.innerHTML =
      '<kbd>' +
      (device === 'pad' ? legend.pad[7][i] : i + 1) +
      '</kbd>' +
      (p
        ? '<i style="background-position:' +
          (p.item % 2) * 100 +
          '% ' +
          Math.floor(p.item / 2) * 100 +
          '%"></i>' +
          (p.item === 3 ? '<b>' + p.charges + '</b>' : '')
        : '')
  })
}
function loop(now: number) {
  const dt = previous ? Math.min((now - previous) * 0.001, 0.08) : 0
  previous = now
  // Dynamic resolution follows real frame cost, independent of replay speed.
  if (!replay?.paused && !recording) scene.g.budget(dt)
  if (state === 'replay' && replay) {
    const { movie, view, paused } = replay
    const rate = recording ? 1 : speed || (replay.slow > 0 ? 0.35 : 1)
    if (!paused) replay.slow = Math.max(0, replay.slow - dt)
    accum += paused ? 0 : dt * rate
    if (!movie.run.foes.every((f) => drawable(f, view.g))) accum = 0
    while (accum >= step && movie.remaining > 0) {
      if (accum < step * 2) tween.mark(movie.run)
      movie.tick()
      accum -= step
    }
    if (!paused) sound.score(movie.run, rate < 1)
    tween.draw(accum / step, () =>
      view.render(
        movie.run,
        1,
        paused ? 0 : dt * rate,
        speed || recording ? 0 : Math.sin((movie.frame + accum / step) * step * 0.68),
        sound.bass,
      ),
    )
    film.valueAsNumber = movie.frame
    label('timecode', movie.remaining.toFixed(1) + ' s')
    if (paused) {
      if (view.g.streaming) frame = requestAnimationFrame(loop)
      return
    }
    if (!movie.remaining) {
      if (recording) {
        stopExport(true)
        setPlayback(true)
      } else returnFromReplay()
      return
    }
  } else if (state === 'intro') {
    intro += dt
    sound.score(run, false, true)
    const progress = clamp((intro - 0.18) / 1.52)
    scene.render(run, progress, dt, 0, sound.bass)
    if (progress === 1) {
      enter('fight')
      return
    }
  } else if (state === 'fight') {
    const key = (a: string, b: string) => Number(keys.has(a) || keys.has(b))
    const x = horizontal()
    const z = stickZ + padZ + key('KeyS', 'ArrowDown') - key('KeyW', 'ArrowUp')
    const norm = Math.max(1, Math.hypot(x, z))
    input.x = x / norm
    input.z = z / norm
    accum += dt
    // Hold the clock until every attacker has a visible pose, and say so if it lasts.
    if (!run.foes.every((f) => drawable(f, scene.g))) {
      accum = 0
      if ((held += dt) > 0.4) status('불러오는 중…')
    } else if (held) {
      held = 0
      status()
    }
    while (accum >= step) {
      reel.record(run, input)
      if (accum < step * 2) tween.mark(run)
      run.tick(input)
      accum -= step
    }
    if (run.hero.hp) sound.score(run)
    tween.draw(accum / step, () => scene.render(run, 1, dt, 0, sound.bass))
    paintHUD()
    if (!run.hero.hp && run.hero.time > 1.95) {
      enter('dead')
      return
    }
  } else return
  frame = requestAnimationFrame(loop)
}
function horizontal() {
  return (
    stickX +
    padX +
    Number(keys.has('KeyD') || keys.has('ArrowRight')) -
    Number(keys.has('KeyA') || keys.has('ArrowLeft'))
  )
}
// Standard-mapping gamepads. Face buttons punch, kick, slip and grab; bumpers guard and use
// pockets; the right trigger rushes. The stick or d-pad moves.
const padActions: Partial<Record<number, Action>> = {
  0: 'dash',
  1: 'loot',
  2: 'jab',
  3: 'kick',
  4: 'one',
  5: 'guard',
  6: 'two',
  7: 'rush',
}
// Reward choices follow the face buttons' screen order: left, top, right. The bottom skips.
const padChoices: Partial<Record<number, number>> = { 2: 0, 3: 1, 1: 2, 0: -1 }
let padX = 0,
  padZ = 0,
  padFrame = 0
const padHints: Record<string, string> = { 'A D': 'STICK', SPACE: 'A', J: 'X', K: 'Y', E: 'B', L: 'RB', '1  /  2': 'LB  /  LT' }
let padIndex: number | undefined
const padDown = new Set<number>()
function padPress(button: number) {
  if (loading) return
  if (!manual.hidden) {
    if (button === 1 || button === 9) controls()
    return
  }
  if (button === 9) {
    if (state === 'fight') pause()
    else if (state === 'menu' || state === 'dead') void newRun()
    else if (state === 'pause' || state === 'intro') enter('fight')
    return
  }
  if (state === 'menu' || state === 'dead') {
    if (button === 0) void newRun()
    return
  }
  if (state === 'pause') {
    if (button === 0) enter('fight')
    return
  }
  if (state === 'fight' && run.offer) {
    const choice = padChoices[button]
    if (choice !== undefined) pick(choice)
    return
  }
  const action = padActions[button]
  if (action && (state === 'fight' || state === 'intro')) press(button, action)
}
function pollPad() {
  let pad: Gamepad | null | undefined
  try {
    pad = navigator.getGamepads?.().find((p) => p?.connected && p.mapping === 'standard')
  } catch {
    // An embedding page can disable the gamepad API.
  }
  if (!pad || pad.index !== padIndex) {
    for (const button of padDown) release(button, true)
    padDown.clear()
    padX = padZ = 0
    padIndex = pad?.index
    if (!pad && device === 'pad') useDevice(coarse ? 'touch' : 'keys')
  }
  if (!pad) {
    padFrame = 0
    return
  }
  const axis = (v = 0) => (Math.abs(v) < 0.24 ? 0 : v)
  const button = (i: number) => Number(!!pad.buttons[i]?.pressed)
  padX = clamp(axis(pad.axes[0]) + button(15) - button(14), -1, 1)
  padZ = clamp(axis(pad.axes[1]) + button(13) - button(12), -1, 1)
  if (padX || padZ) useDevice('pad')
  pad.buttons.forEach(({ pressed }, i) => {
    if (pressed === padDown.has(i)) return
    if (pressed) {
      useDevice('pad')
      padDown.add(i)
      padPress(i)
    } else {
      padDown.delete(i)
      release(i)
    }
  })
  padFrame = requestAnimationFrame(pollPad)
}
function connectPad() {
  if (!padFrame) padFrame = requestAnimationFrame(pollPad)
}
window.addEventListener('gamepadconnected', connectPad)
connectPad()
window.addEventListener('pointerdown', (e) => useDevice(e.pointerType === 'touch' ? 'touch' : 'keys'), true)
const bindings: Record<string, Action> = {
  KeyJ: 'jab',
  KeyK: 'kick',
  ShiftLeft: 'kick',
  ShiftRight: 'kick',
  KeyL: 'guard',
  Space: 'dash',
  KeyE: 'loot',
  Digit1: 'one',
  Digit2: 'two',
  KeyF: 'rush',
}
function toggleSound() {
  sound.toggle()
  el('audio')
    .querySelector('use')!
    .setAttribute('href', sound.enabled ? '#volume' : '#muted')
  el('audio').setAttribute('aria-pressed', String(sound.enabled))
  sound.play('go')
}
window.addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return
  useDevice('keys')
  const code = e.code
  if (e.repeat) {
    if (code === 'Space' || code === 'Enter') e.preventDefault()
    return
  }
  if (state === 'replay' && recording && code !== 'Escape') {
    e.preventDefault()
    return
  }
  if (state === 'replay' && ['ArrowLeft', 'ArrowRight', 'KeyH'].includes(code)) {
    e.preventDefault()
    el(code === 'KeyH' ? 'clean' : code === 'ArrowLeft' ? 'prev' : 'next').click()
    return
  }
  if (state === 'replay' && code === 'Space') {
    e.preventDefault()
    el('playback').click()
    return
  }
  if (state === 'replay' && (code === 'Escape' || code === 'KeyR')) return returnFromReplay()
  if (code === 'KeyR' && (state === 'pause' || state === 'dead')) return watch()
  if (code === 'Escape') {
    if (!manual.hidden) controls()
    else if (state === 'intro') enter('fight')
    else pause()
    return
  }
  if (!manual.hidden) return
  if (code === 'KeyM') return toggleSound()
  if (state === 'fight' && run.offer && /^Digit[0-3]$/.test(code)) {
    e.preventDefault()
    pick(Number(code.slice(-1)) - 1)
    return
  }
  if (code === 'Enter') {
    if (e.target instanceof Element && e.target.matches('button, a') && state !== 'fight') return
    if (state === 'menu' || state === 'dead') void newRun()
    else if (state === 'pause' || state === 'intro') enter('fight')
    return
  }
  if (state === 'intro' || (state === 'menu' && loading)) {
    if (!bindings[code] || ['jab', 'guard'].includes(bindings[code])) {
      keys.add(code)
      if (bindings[code]) {
        holds.set(code, bindings[code])
        input.held.add(bindings[code])
      }
    }
    e.preventDefault()
    return
  }
  if (state !== 'fight') return
  keys.add(code)
  if (run.offer) return
  const action = bindings[code]
  if (action) {
    e.preventDefault()
    press(code, action)
  }
})
window.addEventListener('keyup', (e) => {
  keys.delete(e.code)
  release(e.code)
})
window.addEventListener('blur', () => {
  resetInput()
  if (state === 'fight') pause()
})
document.addEventListener('visibilitychange', () => {
  if (document.hidden && state === 'fight') pause()
  if (document.hidden && replay) {
    stopExport(false)
    setPlayback(true)
  }
  if (document.hidden && state === 'intro') enter('pause')
})
window.addEventListener('pagehide', save)
// Right click parries, so no menu may open over the HUD either.
document.oncontextmenu = (e) => {
  if (state !== 'menu') e.preventDefault()
}
// A clicked button must not keep the focus: Enter would press it again mid-fight.
for (const node of [hud, el('tools')]) node.onmousedown = (e) => e.preventDefault()
stage.onpointerdown = (e) => {
  if (state === 'replay' && !recording) {
    el('cinema').hidden = false
    return
  }
  if ((state !== 'fight' && state !== 'intro') || e.pointerType === 'touch' || run.offer) return
  if (e.button === 0 || e.button === 2) press('mouse' + e.button, e.button === 0 ? 'jab' : 'guard')
}
window.addEventListener('pointerup', (e) => {
  if (e.pointerType === 'mouse') release('mouse' + e.button)
})
let recording: MediaRecorder | undefined
function stopExport(save: boolean) {
  if (!recording) return
  if (!save) recording.onstop = null
  if (recording.state !== 'inactive') recording.stop()
  for (const track of recording.stream.getTracks()) track.stop()
  sound.detach()
  recording = undefined
  el('cinema').hidden = false
  status()
}
el('export').onclick = async () => {
  if (!replay || recording) return
  let stream: MediaStream | undefined
  try {
    stream = stage.captureStream(60)
    const audio = sound.track()
    if (audio) stream.addTrack(audio)
    const mimeType = ['video/webm;codecs=vp9,opus', 'video/webm', 'video/mp4'].find((t) =>
      MediaRecorder.isTypeSupported(t),
    )
    const recorder = (recording = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 7500000 }))
    const chunks: Blob[] = []
    recorder.ondataavailable = (e) => {
      if (e.data.size) chunks.push(e.data)
    }
    recorder.onstop = () => {
      if (!chunks.length) {
        status('Your browser could not save this clip.')
        return
      }
      const link = document.createElement('a')
      const type = chunks[0].type
      link.href = URL.createObjectURL(new Blob(chunks, { type }))
      link.download = 'corridor-' + Math.floor(run.farthest) + 'm.' + (type.includes('mp4') ? 'mp4' : 'webm')
      link.click()
      setTimeout(() => URL.revokeObjectURL(link.href), 30000)
    }
    recorder.onerror = () => {
      stopExport(false)
      status('Clip recording failed.')
    }
    setPlayback(true)
    const { movie, view } = replay
    movie.seek(0)
    view.reset()
    view.render(movie.run, 1, 0)
    el('cinema').hidden = true
    status('Saving clip…')
    const audioReady = sound.prepare(movie.run)
    if (audioReady) await Promise.race([audioReady, new Promise((resolve) => setTimeout(resolve, 1800))])
    while (recording === recorder && view.g.streaming) await new Promise(requestAnimationFrame)
    if (recording !== recorder) return
    view.render(movie.run, 1, 0)
    recorder.start()
    setPlayback(false)
  } catch {
    stopExport(false)
    for (const track of stream?.getTracks() ?? []) track.stop()
    sound.detach()
    status('Your browser could not record this clip.')
  }
}
function setPlayback(paused: boolean) {
  if (!replay) return
  if (paused) sound.rest()
  else sound.unlock()
  replay.paused = paused
  label('playback', paused ? 'Play' : 'Pause')
  previous = accum = 0
  tween.clear()
  cancelAnimationFrame(frame)
  frame = requestAnimationFrame(loop)
}
film.oninput = () => {
  if (!replay) return
  replay.slow = 0
  replay.movie.seek(film.valueAsNumber)
  replay.view.reset()
  setPlayback(true)
}
el('playback').onclick = () => {
  if (!replay) return
  if (!replay.movie.remaining) {
    replay.movie.seek(0)
    replay.view.reset()
  }
  setPlayback(!replay.paused)
}
el('watch').onclick = () => watch()
el('fullRun').onclick = () => watch('full')
el('highlight').onclick = () => watch('best')
el('clean').onclick = () => {
  el('cinema').hidden = !el('cinema').hidden
}
for (const [id, n] of [
  ['prev', -1],
  ['next', 1],
] as const)
  el(id).onclick = () => {
    if (!replay) return
    film.valueAsNumber = replay.movie.frame + n
    film.dispatchEvent(new Event('input'))
  }
el('back').onclick = returnFromReplay
el('rate').onclick = () => {
  speed = speed === 0 ? 1 : speed === 1 ? 0.5 : speed === 0.5 ? 0.25 : 0
  label('rate', speed ? speed + '×' : 'Auto')
}
start.onclick = () => void newRun()
el('pause').onclick = pause
el('resume').onclick = () => (state === 'dead' ? void newRun() : pause())
el('quit').onclick = () => enter('menu')
el('gore').onclick = () => {
  Gore.enabled = !Gore.enabled
  try {
    localStorage.setItem(blood, Gore.enabled ? 'on' : 'off')
  } catch {}
  paintGore()
}
el('audio').onclick = toggleSound
el('full').hidden = !document.fullscreenEnabled
el('full').onclick = () =>
  void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen())
document.onfullscreenchange = () =>
  el('full')
    .querySelector('use')!
    .setAttribute('href', document.fullscreenElement ? '#shrink' : '#expand')
document
  .querySelectorAll<HTMLButtonElement>('.controls,.close')
  .forEach((button) => (button.onclick = controls))
bag.forEach((button, i) => (button.onclick = () => input.buffer.set(i ? 'two' : 'one', 0.16)))
let stickX = 0,
  stickZ = 0
const stick = el('stick')
function steer(e: PointerEvent) {
  const b = stick.getBoundingClientRect()
  stickX = clamp((e.clientX - b.left - b.width / 2) / (b.width * 0.28), -1, 1)
  stickZ = clamp((e.clientY - b.top - b.height / 2) / (b.height * 0.28), -1, 1)
  if (Math.abs(stickX) < 0.2) stickX = 0
  if (Math.abs(stickZ) < 0.2) stickZ = 0
  stick.querySelector('i')!.style.transform = 'translate(' + stickX * 70 + '%,' + stickZ * 70 + '%)'
}
stick.onpointerdown = (e) => {
  stick.setPointerCapture(e.pointerId)
  steer(e)
}
stick.onpointermove = (e) => {
  if (stick.hasPointerCapture(e.pointerId)) steer(e)
}
stick.onlostpointercapture = () => {
  stickX = stickZ = 0
  stick.querySelector('i')!.style.transform = ''
}
for (const [a, name] of [
  ['loot', 'Take'],
  ['rush', 'Rush'],
  ['dash', 'Dash'],
  ['guard', 'Parry'],
  ['kick', 'Kick'],
  ['jab', 'Punch'],
] as const) {
  const button = document.createElement('button')
  if (a === 'loot') button.id = 'context'
  button.textContent = name
  button.onpointerdown = (e) => {
    button.setPointerCapture(e.pointerId)
    press(a, a)
  }
  button.onlostpointercapture = () => release(a)
  el('actions').append(button)
}
for (let i = 0; i < 48; i++) {
  const ember = document.createElement('i')
  ember.style.cssText =
    'left:' +
    Math.random() * 100 +
    '%;top:' +
    Math.random() * 115 +
    '%;animation-duration:' +
    (4 + Math.random() * 9) +
    's;animation-delay:-' +
    Math.random() * 12 +
    's;scale:' +
    (Math.random() + 0.18)
  el('ash').append(ember)
}
menu.onpointermove = (e) => {
  menu.style.setProperty('--px', (e.clientX / innerWidth - 0.5) * -10 + 'px')
  menu.style.setProperty('--py', (e.clientY / innerHeight - 0.5) * -7 + 'px')
}
