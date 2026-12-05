import type { ClientModule } from 'claude-code'

// 趴在输入框上的像素小人。所有尺寸以“像素”计：1 像素 = 1 列宽、半行高，接近正方形。

type Props = { mood: string; cols: number; rows: number }
type State = {
  f: number
  look: number // 眼睛看哪边：-1 左、0 正前、1 右
  isHover: boolean
  isPressed: boolean
  clicks: number[] // 最近几次点击的帧
  dizzyUntil: number
  tick: number // 33ms 一跳的物理时钟；f 每 3 跳走一格
  ox: number // 小人离“家”（输入框上沿）的偏移，像素
  oy: number
  vx: number
  vy: number
  grab: { x: number; y: number; sx: number; sy: number; isDragging: boolean } | null
  landT: number // 落地回弹剩余的跳数
  wx: number // 散步走出去的距离（像素，负数 = 往左）
  wTarget: number
  lastMood: string
  moodSinceF: number // 当前状态从哪一帧开始（用来判断忙了多久）
  hoverSinceF: number
  flips: number // 拖动时左右甩的次数，甩多了落地会晕
  startleUntil: number
}
type Rect = [x: number, y: number, w: number, h: number, color: string]

const ORANGE = '#D97757'
const INK = '#1F1A17'
const TEAR = '#6AB7FF'
const GOLD = '#F5C542'
const PINK = '#E8607A'
const HEART = '#B0123E' // 心心眼用深一点的红，在橙色身上看得清
const WOOD = '#B07A47'
const WOOD_DARK = '#8B5A2B'
const STEEL = '#7C8591'
const STEEL_LIGHT = '#C9D0D8'

export const WIDTH = 22 // 列
export const ROWS = 8 // 行（= 16 像素高）
const SCALE = 0.6 // 整体缩放
const RIGHT_MARGIN = 3 / SCALE // 家离输入框右边缘留 3 列
const GROUND = 16 // 小人脚底所在的像素行
const JUMP = [0, -1, -2.5, -3, -2.5, -1, 0, 0, -1, 0]

function eyes(mood: string, isBlink: boolean, look: number): Rect[] {
  switch (mood) {
    case 'love': // 心心眼
      return [3, 8].flatMap((x): Rect[] => [
        [x, 2, 0.9, 0.8, HEART], [x + 1.4, 2, 0.9, 0.8, HEART], [x, 2.6, 2.3, 0.8, HEART], [x + 0.6, 3.3, 1.1, 0.6, HEART],
      ])
    case 'laptop': // 越过屏幕往下看
      return [[4, 1.6, 1, 1.2, INK], [9, 1.6, 1, 1.2, INK]]
    case 'listen': // 低头看你打字
      return [[3, 3, 1, 1.5, INK], [8, 3, 1, 1.5, INK]]
    case 'startle':
    case 'held': // 被拎起来：瞪大眼
      return [[4, 1.5, 1, 1.5, INK], [9, 1.5, 1, 1.5, INK]]
    case 'squish': // > <
      return [
        [3, 2.5, 0.75, 0.75, INK], [3.75, 3.25, 0.75, 0.75, INK], [3, 4, 0.75, 0.75, INK],
        [10.25, 2.5, 0.75, 0.75, INK], [9.5, 3.25, 0.75, 0.75, INK], [10.25, 4, 0.75, 0.75, INK],
      ]
    case 'dizzy': // x x
      return [3.5, 8.5].flatMap((x): Rect[] => [
        [x, 2, 0.6, 0.6, INK], [x + 1.2, 2, 0.6, 0.6, INK], [x + 0.6, 2.6, 0.6, 0.6, INK],
        [x, 3.2, 0.6, 0.6, INK], [x + 1.2, 3.2, 0.6, 0.6, INK],
      ])
    case 'happy':
    case 'pet':
      return [3, 8].flatMap((x): Rect[] => [[x, 3, 1, 1, INK], [x + 1, 2, 1, 1, INK], [x + 2, 3, 1, 1, INK]])
    case 'sad':
      return [[3, 2, 1, 0.5, INK], [4, 3, 1, 1, INK], [10, 2, 1, 0.5, INK], [9, 3, 1, 1, INK]]
    case 'sleep':
      return [[3.5, 3, 2, 0.5, INK], [8.5, 3, 2, 0.5, INK]]
    case 'hammer':
      return [[5, 2.5, 1, 1.5, INK], [10, 2.5, 1, 1.5, INK]]
    case 'work':
      return [[4, 3, 1, 2, INK], [9, 3, 1, 2, INK]]
    case 'think':
      return isBlink ? [[5, 2, 1, 0.5, INK], [10, 2, 1, 0.5, INK]] : [[5, 1, 1, 2, INK], [10, 1, 1, 2, INK]]
    default:
      return isBlink
        ? [[4 + look, 3, 1, 0.5, INK], [9 + look, 3, 1, 0.5, INK]]
        : [[4 + look, 2, 1, 2, INK], [9 + look, 2, 1, 2, INK]]
  }
}

// 锤子三种姿势：举起、斜着、砸下（以握柄末端为支点）
function hammer(phase: number): Rect[] {
  if (phase === 3 || phase === 4) {
    return [[13, 2.6, 4.5, 0.8, WOOD_DARK], [17.4, 1, 1.6, 3.2, STEEL], [18.6, 1, 0.4, 3.2, STEEL_LIGHT]]
  }
  if (phase === 2 || phase === 5) {
    return [
      [13, 2, 1, 1, WOOD_DARK], [14, 1, 1, 1, WOOD_DARK], [15, 0, 1, 1, WOOD_DARK],
      [14.3, -1.7, 1.4, 1.4, STEEL], [15.3, -0.7, 1.4, 1.4, STEEL], [16.3, 0.3, 1.4, 1.4, STEEL],
    ]
  }
  return [[12.6, -1.5, 0.8, 4.5, WOOD_DARK], [11.4, -2.6, 3.2, 1.6, STEEL], [11.4, -2.6, 3.2, 0.4, STEEL_LIGHT]]
}

// 闲着时每 70 帧（约 8 秒）挑一个小动作
export const IDLE_WINDOW = 70
export function idleAct(f: number): number {
  return (Math.floor(f / IDLE_WINDOW) * 7919) % 13
}

type Extra = {
  isWalking?: boolean
  facing?: number
  busyFrames?: number
  hoverFrames?: number
  workVariant?: 'keyboard' | 'laptop'
}

const LID = '#AEB6C1'
const LID_EDGE = '#C9D0D8'
const LAPTOP_DARK = '#3A3F47'
const LAPTOP_SIDE = '#5B616B'
const CODE_COLORS = ['#9CDCFE', '#C586C0', '#DCDCAA', '#4EC9B0']

// 从背后掏出笔记本 → 放到身前 → 掀开屏幕 → 低头打字（b = 这段开始后的帧数）
function laptopScene(b: number, f: number) {
  const r: Rect[] = []
  let armL = 0
  let armR = 0
  let dx = 0
  let eyes: string | null = null
  if (b < 3) {
    // 右手伸到背后摸电脑，电脑边从肩膀后面露出来
    armR = -1.5
    dx = -0.25
    r.push([12.2, 1.4 - b * 0.4, 2.6, 0.6, LAPTOP_SIDE])
  } else if (b < 5) {
    // 合着的电脑落到身前
    armL = armR = 0.5
    const y = b === 3 ? 4 : 5.6
    r.push([3, y, 8, 0.8, LAPTOP_SIDE], [3, y + 0.8, 8, 0.3, LAPTOP_DARK])
  } else if (b < 7) {
    // 掀开屏幕
    const lid = b === 5 ? 1.5 : 3.2
    r.push([3, 6.2 - lid, 8, lid, LID], [6.6, 6.2 - lid * 0.6, 0.8, 0.8, ORANGE], [2.5, 6.2, 9, 0.8, LAPTOP_DARK])
    eyes = 'laptop'
  } else {
    // 打字：两只手轮流敲，屏幕的光映在脸上，代码字符往上蹦
    armL = f % 2 ? 1 : 0.25
    armR = f % 2 ? 0.25 : 1
    r.push(
      [3.5, 2.5, 7, 0.5, '#E9967A'],
      [3, 3, 8, 3.2, LID], [3, 3, 8, 0.3, LID_EDGE], [6.6, 4.1, 0.8, 0.8, ORANGE],
      [2.5, 6.2, 9, 0.8, LAPTOP_DARK],
    )
    for (let i = 0; i < 2; i++) {
      const t = (f + i * 3) % 6
      r.push([3.5 + ((f * 3 + i * 5) % 7), 2.6 - t * 0.6, 0.5, 0.5, CODE_COLORS[(f + i) % 4] ?? '#9CDCFE'])
    }
    eyes = 'laptop'
  }
  return { r, armL, armR, dx, eyes }
}

function frame(
  mood: string,
  f: number,
  hoverLook: number | null,
  swing = 0,
  landT = 0,
  extra: Extra = {},
): { rects: Rect[]; zs: [number, number, string][] } {
  const isHammer = mood === 'hammer'
  const ox = isHammer ? 1 : 4
  const oy = GROUND - 8
  let dx = 0
  let dy = 0
  let armL = 0
  let armR = 0
  let isBlink = f % 36 < 2
  let look = 0
  let bodyTop = 0 // 压扁时身体变矮
  let sink = 0 // 往输入框里缩（只露出上半身）
  let facing = 1 // -1 = 镜像（转身）
  let eyesMood = mood
  let isWalkLegs = false
  let isKeyboard = mood === 'work'
  const useLaptop = (b: number) => {
    const L = laptopScene(b, f)
    armL = L.armL
    armR = L.armR
    dx = L.dx
    local.push(...L.r)
    if (L.eyes) eyesMood = L.eyes
    isKeyboard = false
  }
  const local: Rect[] = [] // 跟着小人身体动的
  const world: Rect[] = [] // 固定在画布上的
  const zs: [number, number, string][] = []

  switch (mood) {
    case 'idle': {
      dy = Math.floor(f / 6) % 2 ? -0.5 : 0
      if (extra.isWalking) {
        // 散步：一颠一颠，看着前进的方向
        dy = f % 2 ? -0.5 : 0
        isWalkLegs = true
        look = extra.facing ?? 0
        break
      }
      if (hoverLook !== null) {
        // 鼠标停在身上：眼睛跟着看，身子微微倾过去，手抬起来等摸
        look = hoverLook
        dx = hoverLook * 0.25
        armL = armR = -0.5
        if ((extra.hoverFrames ?? 0) > 25) {
          // 停久了：心心眼 + 脸红 + 冒小爱心
          eyesMood = 'love'
          local.push([2.6, 4.3, 1.6, 0.5, '#F29AA8'], [9.8, 4.3, 1.6, 0.5, '#F29AA8'])
          const t = f % 16
          if (t < 12) world.push([ox + 13, oy - 1 - t * 0.3, 0.6, 0.5, PINK], [ox + 14, oy - 1 - t * 0.3, 0.6, 0.5, PINK], [ox + 12.8, oy - 0.5 - t * 0.3, 2, 0.5, PINK], [ox + 13.3, oy - t * 0.3, 1, 0.5, PINK])
        }
        break
      }
      const t = f % IDLE_WINDOW
      switch (idleAct(f)) {
        case 1: // 左右张望
          if (t < 20) look = t < 10 ? -1 : 1
          break
        case 2: // 挥手
          if (t < 20) armR = Math.floor(t / 2) % 2 ? -1.5 : -0.5
          break
        case 3: // 小跳一下
          if (t < 10) dy = JUMP[t] ?? 0
          break
        case 4: // 伸懒腰
          if (t < 20) {
            armL = armR = -1.5
            isBlink = t >= 4 && t < 16
          }
          break
        case 5: { // 跳舞
          if (t >= 30) break
          const beat = Math.floor(t / 2) % 2
          dy = beat ? -0.75 : 0
          dx = beat ? 0.5 : -0.5
          armL = beat ? -1.5 : 0.5
          armR = beat ? 0.5 : -1.5
          const n = t % 10
          if (n < 8) zs.push([ox + 15 + n * 0.15, oy - 1 - n * 0.4, '♪'])
          if ((t + 5) % 10 < 8) zs.push([ox - 3, oy - 1 - ((t + 5) % 10) * 0.4, '♫'])
          break
        }
        case 6: // 打喷嚏
          if (t < 9) {
            eyesMood = 'squish'
            dy = -(t / 9) * 0.75
            armL = armR = -0.5
          } else if (t < 14) {
            eyesMood = 'squish'
            dx = -0.75
            dy = 0.25
            for (let i = 0; i < 4; i++) world.push([ox - 1 - (t - 9) * 0.9 - (i % 2) * 0.6, oy + 2.5 + i * 0.6, 0.5, 0.5, '#B4B9C0'])
            zs.push([ox + 6.5, oy - 3, '!'])
          }
          break
        case 7: // 缩进输入框里，探头张望，再蹦出来
          if (t < 6) sink = t * 0.8
          else if (t < 24) {
            sink = 4.8
            look = Math.floor(t / 5) % 2 ? -1 : 1
          } else if (t < 28) sink = 4.8 - (t - 24) * 1.6
          else if (t < 38) dy = JUMP[t - 28] ?? 0
          break
        case 11: // 掏出电脑看一眼，敲几下
          if (t < 30) useLaptop(t)
          break
        case 9: // 慢慢眨眼
          isBlink = (t >= 5 && t < 11) || (t >= 14 && t < 18)
          break
        case 10: // 原地转圈跳
          if (t < 18) {
            facing = Math.floor(t / 3) % 2 ? -1 : 1
            dy = JUMP[t % 10] ?? 0
            armL = armR = -1
          }
          break
      }
      break
    }
    case 'startle': // 睡着时被戳醒
      dy = -2.5
      armL = armR = -1.5
      zs.push([ox + 6.5, oy - 4.5, '!'])
      break
    case 'listen': // 你在打字：低头看，点点头
      dy = f % 6 < 3 ? 0.5 : 0
      break
    case 'squish':
      bodyTop = 1.5
      armL = armR = 1
      break
    case 'held': // 被拎着：手举高，腿跟着甩
      armL = armR = -1.5
      break
    case 'land': { // 落地：先压扁，再弹一下，脚边扬起灰
      if (landT > 5) {
        bodyTop = 1.5
        armL = armR = 1
      } else if (landT > 2) dy = -0.75
      const spread = (10 - landT) * 0.45
      if (landT > 1) {
        world.push(
          [ox + 1 - spread, oy + 7.4 - spread * 0.25, 0.8, 0.6, '#8A8F98'],
          [ox + 12.4 + spread, oy + 7.4 - spread * 0.25, 0.8, 0.6, '#8A8F98'],
          [ox + 2.2 - spread * 0.6, oy + 7.8, 0.6, 0.4, '#B4B9C0'],
          [ox + 11.4 + spread * 0.6, oy + 7.8, 0.6, 0.4, '#B4B9C0'],
        )
      }
      break
    }
    case 'dizzy': {
      dx = [-0.5, 0, 0.5, 0][f % 4] ?? 0
      for (let i = 0; i < 3; i++) {
        const a = f * 0.6 + (i * Math.PI * 2) / 3
        local.push([6.6 + Math.cos(a) * 5, -1.6 + Math.sin(a) * 0.9, 0.8, 0.8, GOLD])
      }
      break
    }
    case 'think': {
      dy = Math.floor(f / 9) % 2 ? -0.5 : 0
      const n = Math.floor(f / 3) % 4
      for (let i = 0; i < n; i++) world.push([16 + i * 1.6, 4, 1, 1, ORANGE])
      break
    }
    case 'work':
      if ((extra.busyFrames ?? 0) > 180) local.push([12.6, 0.5 + (f % 10) * 0.25, 0.6, 0.9, TEAR]) // 忙太久，流汗
      if (extra.workVariant === 'laptop') {
        useLaptop(extra.busyFrames ?? 99)
        break
      }
      armL = f % 2 ? 1 : 0
      armR = f % 2 ? 0 : 1
      break
    case 'hammer': {
      const phase = f % 6
      dy = phase === 3 ? 0.5 : 0
      if ((extra.busyFrames ?? 0) > 180) local.push([1, 0.5 + (f % 10) * 0.25, 0.6, 0.9, TEAR])
      local.push(...hammer(phase))
      world.push(
        [ox + 16, oy + 5, 3.5, 3, WOOD], [ox + 16, oy + 5, 3.5, 0.5, WOOD_DARK],
        [ox + 17.5, oy + 4, 0.5, 1, STEEL], [ox + 17.1, oy + 3.75, 1.3, 0.4, STEEL_LIGHT],
      )
      if (phase === 3) {
        world.push([ox + 19.4, oy + 3, 0.6, 0.6, GOLD], [ox + 16.2, oy + 2.4, 0.6, 0.6, GOLD], [ox + 18.8, oy + 0.6, 0.6, 0.6, GOLD])
      }
      break
    }
    case 'happy':
    case 'pet':
      dy = JUMP[f % JUMP.length] ?? 0
      armL = Math.floor(f / 2) % 2 ? -1 : 0
      armR = Math.floor(f / 2) % 2 ? 0 : -1
      if (mood === 'happy') {
        const spots: [number, number][] = [[1, 3], [19, 2], [11, 0], [20, 7], [0, 8]]
        spots.forEach(([x, y], i) => {
          if ((f + i * 2) % 5 < 3) world.push([x, y + 0.5, 1.5, 0.5, GOLD], [x + 0.5, y, 0.5, 1.5, GOLD])
        })
      } else {
        ;[5, 10, 15].forEach((x, i) => {
          const t = (f + i * 8) % 24
          if (t > 18) return
          const y = 6 - t * 0.3
          world.push([x, y, 0.6, 0.5, PINK], [x + 1, y, 0.6, 0.5, PINK], [x - 0.2, y + 0.5, 2, 0.5, PINK], [x + 0.2, y + 1, 1.2, 0.5, PINK], [x + 0.5, y + 1.5, 0.6, 0.5, PINK])
        })
      }
      break
    case 'sad':
      dx = f % 2 ? 0.25 : -0.25
      local.push([4, 4 + (f % 8) * 0.3, 0.5, 0.75, TEAR], [9.5, 4 + ((f + 4) % 8) * 0.3, 0.5, 0.75, TEAR])
      break
    case 'sleep':
      dy = Math.floor(f / 10) % 2 ? 0.5 : 0
      for (let i = 0; i < 3; i++) {
        const t = (f + i * 10) % 30
        zs.push([ox + 14 + t * 0.12, oy - 1 - t * 0.2, i === 1 ? 'Z' : 'z'])
      }
      break
  }

  const body: Rect[] = [
    bodyTop ? [1.5, bodyTop, 11, 6 - bodyTop, ORANGE] : [2, 0, 10, 6, ORANGE],
    [0, 2 + armL, 2, 2, ORANGE],
    [12, 2 + armR, 2, 2, ORANGE],
    ...eyes(mood === 'land' ? (landT > 5 ? 'squish' : 'idle') : eyesMood, isBlink, look),
    ...local,
  ]
  const legs: Rect[] = [[3, 6, 1, 2, ORANGE], [5, 6, 1, 2, ORANGE], [8, 6, 1, 2, ORANGE], [10, 6, 1, 2, ORANGE]]
  // 跳起来时腿跟着身体走，平时腿站在地上
  const legLift = (dy < 0 ? dy : 0) + sink
  const mirror = ([x, y, w, hh, c]: Rect): Rect => (facing === -1 ? [14 - x - w, y, w, hh, c] : [x, y, w, hh, c])
  const keyboard: Rect[] =
    isKeyboard
      ? [
          [-0.5, 6.5, 15, 1.25, '#3A3F47'],
          ...[0, 1, 2, 3, 4, 5, 6].map((i): Rect => [1 + i * 2, 6.75, 0.75, 0.75, (f + i * 3) % 4 === 0 ? '#F0F2F5' : '#9AA3AF']),
        ]
      : []

  const rects: Rect[] = [
    ...world,
    ...legs.map(([x, y, w, hh, c], i): Rect => [
      ox + dx + x + (mood === 'held' ? swing * (i % 2 ? 1 : 0.7) : 0),
      oy + (mood === 'held' ? dy : legLift) + y + (isWalkLegs && i % 2 === f % 2 ? -0.75 : 0),
      w,
      hh,
      c,
    ]),
    ...body.map(mirror).map(([x, y, w, hh, c]): Rect => [ox + dx + x, oy + dy + sink + y, w, hh, c]),
    ...keyboard.map(([x, y, w, hh, c]): Rect => [ox + x, oy + y, w, hh, c]),
  ]
  return { rects, zs }
}

const START: State = {
  f: 0, look: 0, isHover: false, isPressed: false, clicks: [], dizzyUntil: 0,
  tick: 0, ox: 0, oy: 0, vx: 0, vy: 0, grab: null, landT: 0,
  wx: 0, wTarget: 0, lastMood: 'idle', moodSinceF: 0, hoverSinceF: 0, flips: 0, startleUntil: 0,
}
const WALK_SPEED = 0.3 // 散步速度（像素/跳）

const TICK_MS = 33
const DRAG_FOLLOW = 0.5 // 拖动时跟手的程度：小于 1 有点“分量感”
const SPRING = 0.14 // 回家的弹簧
const DAMPING = 0.76
const SNAP = 0.12 // 离家这么近、速度这么小就吸上去

// 定时器和鼠标回调只注册一次，用这里读到最新的区域大小
const latest = new WeakMap<object, Props>()

const Pet: ClientModule<Props, State> = (props, surface) => {
  const { Box, Text } = surface.elements
  const now = () => surface.state ?? START
  const patch = (next: Partial<State>) => surface.setState({ ...now(), ...next })

  // 区域（单位：像素）和“家”的位置：画布左上角在区域里的坐标
  latest.set(surface, props)
  const home = () => {
    const pr = latest.get(surface) ?? props
    return { x: pr.cols / SCALE - WIDTH - RIGHT_MARGIN, y: (pr.rows * 2) / SCALE - ROWS * 2 }
  }
  const toPx = (ev: { x: number; y: number; fine?: { x: number; y: number } }) => ({
    x: (ev.fine?.x ?? ev.x + 0.5) / SCALE,
    y: ((ev.fine?.y ?? ev.y + 0.5) * 2) / SCALE,
  })
  // 鼠标是否落在小人身上（画布里身体所在的那块）
  const isOnPet = (p: { x: number; y: number }, st: State) => {
    const hm = home()
    const bx = hm.x + st.ox + st.wx + 4
    const by = hm.y + st.oy + ROWS * 2 - 8
    return p.x >= bx - 1 && p.x <= bx + 15 && p.y >= by - 1 && p.y <= by + 9
  }

  if (surface.state === undefined) {
    let tick = 0 // 每个实例自己的计数，不放进 state，免得每 33ms 都重画
    surface.every(TICK_MS, () => {
      const st = now()
      if (surface.isMotionReduced && !st.grab && st.ox === 0 && st.oy === 0) return
      tick += 1
      const isSpriteStep = tick % 3 === 0
      const next: Partial<State> = {}
      let isMoving = false

      if (!st.grab?.isDragging && (st.ox !== 0 || st.oy !== 0)) {
        // 松手后：弹簧把它拉回输入框上，带一点过冲
        const vx = (st.vx - st.ox * SPRING) * DAMPING
        const vy = (st.vy - st.oy * SPRING) * DAMPING
        const ox = st.ox + vx
        const oy = st.oy + vy
        if (Math.hypot(ox, oy) < SNAP * 6 && Math.hypot(vx, vy) < SNAP * 4) {
          Object.assign(next, { ox: 0, oy: 0, vx: 0, vy: 0, landT: 10, flips: 0 })
          // 被甩来甩去，落地后晕一会儿
          if (st.flips >= 4) next.dizzyUntil = st.f + 34
        } else Object.assign(next, { ox, oy, vx, vy })
        isMoving = true
      }
      if (st.landT > 0) {
        next.landT = (next.landT ?? st.landT) - 1
        isMoving = true
      }
      // 记下状态什么时候变的
      const pm = (latest.get(surface) ?? props).mood
      if (pm !== st.lastMood) Object.assign(next, { lastMood: pm, moodSinceF: st.f })

      // 散步：闲着时偶尔沿着输入框往左走一段，再走回来
      const isFree = !st.grab && st.ox === 0 && st.oy === 0 && st.landT === 0 && !st.isHover
      let wTarget = st.wTarget
      if (pm !== 'idle' || !isFree) wTarget = 0
      else if (isSpriteStep && st.f % IDLE_WINDOW === 0 && idleAct(st.f) === 8 && st.wx === 0) {
        const room = Math.max(0, home().x + 2)
        wTarget = -Math.min(room, 12 + ((st.f * 31) % 34))
      }
      if (st.wx !== wTarget || wTarget !== st.wTarget) {
        const speed = pm === 'idle' ? WALK_SPEED : WALK_SPEED * 3
        const d = wTarget - st.wx
        const wx = Math.abs(d) <= speed ? wTarget : st.wx + Math.sign(d) * speed
        // 走到头就掉头回家
        Object.assign(next, { wx, wTarget: wx === wTarget && wTarget !== 0 ? 0 : wTarget })
        isMoving = true
      }

      if (isSpriteStep && surface.isWindowFocused && !surface.isMotionReduced) next.f = (st.f + 1) % 100000
      if (isMoving || next.f !== undefined || next.lastMood !== undefined) patch(next)
    })

    surface.onPointer(ev => {
      const st = now()
      const p = toPx(ev)
      const hm = home()

      if (st.grab) {
        if (ev.type === 'move') {
          const dist = Math.hypot(p.x - st.grab.sx, p.y - st.grab.sy)
          const isDragging = st.grab.isDragging || dist > 1.5
          if (!isDragging) return
          // 跟着鼠标走，但慢半拍，像拎着有重量的东西
          const tx = Math.max(-hm.x - 2, Math.min(RIGHT_MARGIN, p.x - st.grab.x - hm.x))
          const ty = Math.max(-hm.y, Math.min(0, p.y - st.grab.y - hm.y))
          const ox = st.ox + (tx - st.ox) * DRAG_FOLLOW
          const oy = st.oy + (ty - st.oy) * DRAG_FOLLOW
          const vx = ox - st.ox
          const isFlip = Math.abs(vx) > 0.8 && Math.sign(vx) !== Math.sign(st.vx) && st.vx !== 0
          return patch({
            grab: { ...st.grab, isDragging }, ox, oy, vx, vy: oy - st.oy,
            isPressed: false, landT: 0, flips: st.flips + (isFlip ? 1 : 0),
          })
        }
        if (ev.type === 'up') {
          if (st.grab.isDragging) {
            // 松手：带着甩出去的速度飞回家
            return patch({ grab: null, isPressed: false, vx: st.vx * 1.4, vy: st.vy * 1.4 })
          }
          // 没拖动就是点击：连点 4 下转晕，不然摸摸头
          const clicks = [...st.clicks.filter(c => st.f - c < 15), st.f]
          if (clicks.length >= 4) return patch({ grab: null, isPressed: false, clicks: [], dizzyUntil: st.f + 30 })
          const isAsleep = (latest.get(surface) ?? props).mood === 'sleep'
          patch({ grab: null, isPressed: false, clicks, startleUntil: isAsleep ? st.f + 8 : st.startleUntil })
          surface.post({ type: 'pat' })
        }
        return
      }

      if (ev.type === 'leave') return patch({ isHover: false, isPressed: false })
      if (ev.type === 'enter' || ev.type === 'move') {
        if (!isOnPet(p, st)) return st.isHover ? patch({ isHover: false }) : undefined
        const center = hm.x + st.ox + st.wx + 4 + 7
        const look = p.x < center - 2 ? -1 : p.x > center + 2 ? 1 : 0
        if (!st.isHover) patch({ isHover: true, look, hoverSinceF: st.f })
        else if (look !== st.look) patch({ look })
        return
      }
      if (ev.type === 'down' && ev.button !== 'right' && isOnPet(p, st)) {
        // 抓住的位置相对画布左上角
        // 散步途中被抓住：把走出去的距离并进拖动偏移，松手后弹回真正的家
        const ox = st.ox + st.wx
        patch({
          isPressed: true, ox, wx: 0, wTarget: 0, flips: 0,
          grab: { x: p.x - (hm.x + ox), y: p.y - (hm.y + st.oy), sx: p.x, sy: p.y, isDragging: false },
        })
      }
    })
    surface.setState(START)
  }

  const s = now()
  const isFlying = !s.grab && (s.ox !== 0 || s.oy !== 0)
  const mood = s.grab?.isDragging || isFlying
    ? 'held'
    : s.landT > 0
      ? 'land'
      : s.isPressed
        ? 'squish'
        : s.f < s.startleUntil
          ? 'startle'
          : s.f < s.dizzyUntil
            ? 'dizzy'
            : props.mood
  const swing = Math.max(-1.5, Math.min(1.5, -s.vx * 0.6))
  const { rects, zs } = frame(mood, s.f, s.isHover ? s.look : null, swing, s.landT, {
    isWalking: s.wx !== s.wTarget,
    facing: Math.sign(s.wTarget - s.wx),
    busyFrames: s.f - s.moodSinceF,
    hoverFrames: s.f - s.hoverSinceF,
    // 每次开始干活随机挑：敲键盘，或者从背后掏出笔记本
    workVariant: ((s.moodSinceF * 2654435761) >>> 0) % 2 ? 'laptop' : 'keyboard',
  })
  const hm = home()
  const bx = hm.x + s.ox + s.wx
  const by = hm.y + s.oy

  return (
    <Box position="relative" width={props.cols} height={props.rows}>
      {rects.map(([x, y, w, hh, c]) => (
        <Box
          position="absolute"
          left={(bx + x) * SCALE}
          top={((by + y) / 2) * SCALE}
          width={w * SCALE}
          height={(hh / 2) * SCALE}
          backgroundColor={c}
        />
      ))}
      {zs.map(([x, y, z]) => (
        <Box position="absolute" left={(bx + x) * SCALE} top={((by + y) / 2) * SCALE}>
          <Text color="#8A8F98" bold>{z}</Text>
        </Box>
      ))}
    </Box>
  )
}

export default Pet
