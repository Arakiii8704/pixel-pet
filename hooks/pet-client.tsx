import type { ClientModule } from 'claude-code'

// 趴在输入框上的像素小人。所有尺寸以“像素”计：1 像素 = 1 列宽、半行高，接近正方形。
// 小人自己的坐标（local）：身体 x 2–12、y 0–6，腿 y 6–8，手在 x 0–2 和 12–14。

type Props = { mood: string; cols: number; rows: number; helpers?: number; affection?: number; stars?: number }
type Star = { x: number; bornF: number }
type State = {
  f: number
  look: number // 眼睛看哪边：-1 左、0 正前、1 右
  isHover: boolean
  isPressed: boolean
  clicks: number[] // 最近几次点击的帧
  dizzyUntil: number
  ox: number // 小人离“家”（输入框上沿）的偏移，像素
  oy: number
  vx: number
  vy: number
  grab: { x: number; y: number; sx: number; sy: number; tx: number; ty: number; isDragging: boolean } | null
  isThrown: boolean // 被甩出去：受重力、会撞墙
  splatUntil: number // 撞墙贴住
  landT: number // 落地回弹剩余的跳数
  wx: number // 散步/跑回家时离家的距离（像素，负数 = 在左边）
  wTarget: number
  isRunning: boolean
  lastMood: string
  moodSinceF: number // 当前状态从哪一帧开始
  hoverSinceF: number
  flips: number // 拖动时左右甩的次数，甩多了落地会晕
  startleUntil: number
  flipStart: number // 双击翻跟头
  lastHelpers: number
  helpersSinceF: number
  star: Star | null // 地上掉的小星星
  starGotF: number // 刚捡到星星的帧（播收集动画）
}
type Rect = [x: number, y: number, w: number, h: number, color: string]
type Glyph = [x: number, y: number, text: string]

const ORANGE = '#D97757'
const INK = '#1F1A17'
const TEAR = '#6AB7FF'
const GOLD = '#F5C542'
const PINK = '#E8607A'
const HEART = '#B0123E' // 心心眼用深一点的红，在橙色身上看得清
const BLUSH = '#F29AA8'
const WOOD = '#B07A47'
const WOOD_DARK = '#8B5A2B'
const STEEL = '#7C8591'
const STEEL_LIGHT = '#C9D0D8'
const PAPER = '#FFFFFF'
const DUST = '#8A8F98'
const DUST_LIGHT = '#B4B9C0'
const GREEN = '#2DA44E'
const RED = '#CF222E'
const CONFETTI = ['#F5C542', '#E8607A', '#6AB7FF', '#4EC9B0', '#C586C0', '#D97757']

export const WIDTH = 22 // 画布宽（像素）
export const ROWS = 8 // 画布高（行 = 16 像素）
const SCALE = 0.6 // 整体缩放
const RIGHT_MARGIN = 3 / SCALE // 家离输入框右边缘留 3 列
const GROUND = 16 // 小人脚底所在的像素行
const JUMP = [0, -1, -2.5, -3, -2.5, -1, 0, 0, -1, 0]

// ---------- 时间和季节 ----------

function isHolidaySeason() {
  const d = new Date()
  return (d.getMonth() === 11 && d.getDate() >= 1) || (d.getMonth() === 0 && d.getDate() <= 6)
}

function isLateNight() {
  const hour = new Date().getHours()
  return hour >= 23 || hour < 5
}

// ---------- 眼睛 ----------

function eyes(mood: string, isBlink: boolean, look: number): Rect[] {
  switch (mood) {
    case 'love':
      return [3, 8].flatMap((x): Rect[] => [
        [x, 2, 0.9, 0.8, HEART], [x + 1.4, 2, 0.9, 0.8, HEART], [x, 2.6, 2.3, 0.8, HEART], [x + 0.6, 3.3, 1.1, 0.6, HEART],
      ])
    case 'laptop':
      return [[4, 1.6, 1, 1.2, INK], [9, 1.6, 1, 1.2, INK]]
    case 'listen':
      return [[3, 3, 1, 1.5, INK], [8, 3, 1, 1.5, INK]]
    case 'wide':
      return [[4, 1.5, 1, 1.5, INK], [9, 1.5, 1, 1.5, INK]]
    case 'squish':
      return [
        [3, 2.5, 0.75, 0.75, INK], [3.75, 3.25, 0.75, 0.75, INK], [3, 4, 0.75, 0.75, INK],
        [10.25, 2.5, 0.75, 0.75, INK], [9.5, 3.25, 0.75, 0.75, INK], [10.25, 4, 0.75, 0.75, INK],
      ]
    case 'dizzy':
      return [3.5, 8.5].flatMap((x): Rect[] => [
        [x, 2, 0.6, 0.6, INK], [x + 1.2, 2, 0.6, 0.6, INK], [x + 0.6, 2.6, 0.6, 0.6, INK],
        [x, 3.2, 0.6, 0.6, INK], [x + 1.2, 3.2, 0.6, 0.6, INK],
      ])
    case 'happy':
      return [3, 8].flatMap((x): Rect[] => [[x, 3, 1, 1, INK], [x + 1, 2, 1, 1, INK], [x + 2, 3, 1, 1, INK]])
    case 'sad':
      return [[3, 2, 1, 0.5, INK], [4, 3, 1, 1, INK], [10, 2, 1, 0.5, INK], [9, 3, 1, 1, INK]]
    case 'closed':
      return [[3.5, 3, 2, 0.5, INK], [8.5, 3, 2, 0.5, INK]]
    case 'focus':
      return [[5, 2.5, 1, 1.5, INK], [10, 2.5, 1, 1.5, INK]]
    case 'down':
      return [[4, 3, 1, 2, INK], [9, 3, 1, 2, INK]]
    case 'up':
      return isBlink ? [[5, 2, 1, 0.5, INK], [10, 2, 1, 0.5, INK]] : [[5, 1, 1, 2, INK], [10, 1, 1, 2, INK]]
    default:
      return isBlink
        ? [[4 + look, 3, 1, 0.5, INK], [9 + look, 3, 1, 0.5, INK]]
        : [[4 + look, 2, 1, 2, INK], [9 + look, 2, 1, 2, INK]]
  }
}

// ---------- 道具 ----------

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
    armR = -1.5
    dx = -0.25
    r.push([12.2, 1.4 - b * 0.4, 2.6, 0.6, LAPTOP_SIDE])
  } else if (b < 5) {
    armL = armR = 0.5
    const y = b === 3 ? 4 : 5.6
    r.push([3, y, 8, 0.8, LAPTOP_SIDE], [3, y + 0.8, 8, 0.3, LAPTOP_DARK])
  } else if (b < 7) {
    const lid = b === 5 ? 1.5 : 3.2
    r.push([3, 6.2 - lid, 8, lid, LID], [6.6, 6.2 - lid * 0.6, 0.8, 0.8, ORANGE], [2.5, 6.2, 9, 0.8, LAPTOP_DARK])
    eyes = 'laptop'
  } else {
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

// 举在右手上的牌子（木杆 + 白板），内容另画
function sign(lift = 0): Rect[] {
  return [[13, -2 + lift, 0.5, 4, WOOD_DARK], [11, -5.6 + lift, 5, 3.6, PAPER], [11, -2.2 + lift, 5, 0.3, STEEL_LIGHT]]
}

// 放大镜：镜片中心 (lx, 2.75)，镜片后面的那只眼睛被放大
function magnifier(lx: number): Rect[] {
  return [
    [lx - 1, 2, 2, 1.5, '#DDF0FF'],
    [lx - 0.6, 2.1, 1.2, 1.4, INK],
    [lx - 1, 1.5, 2, 0.5, STEEL], [lx - 1, 3.5, 2, 0.5, STEEL],
    [lx - 1.5, 2, 0.5, 1.5, STEEL], [lx + 1, 2, 0.5, 1.5, STEEL],
    [lx + 1.3, 3.8, 0.6, 1.8, WOOD_DARK],
  ]
}

// 迷你分身（帮手）：5 × 3 的小身体，(x, y) 是身体左上角
function mini(x: number, y: number, f: number, i: number): Rect[] {
  const a = (f + i) % 2 ? 0.5 : 0
  return [
    [x + 1, y + 3, 0.5, 1, ORANGE], [x + 3.5, y + 3, 0.5, 1, ORANGE],
    [x, y, 5, 3, ORANGE],
    [x - 1, y + 1 + a, 1, 1, ORANGE], [x + 5, y + 1.5 - a, 1, 1, ORANGE],
    [x + 1.2, y + 1, 0.6, 0.8, INK], [x + 3.2, y + 1, 0.6, 0.8, INK],
  ]
}

function puff(x: number, y: number, age: number): Rect[] {
  const s = 1 + age * 0.5
  return [
    [x - s, y, 1, 1, DUST_LIGHT], [x + 4 + s, y + 0.5, 1, 1, DUST_LIGHT],
    [x + 1.5, y - s, 1, 1, DUST_LIGHT], [x + 2, y + 3 + s * 0.5, 1, 1, DUST_LIGHT],
  ]
}

// 帽子和围巾（画在身体上方，跟着身体动）
function outfit(hat: string | null, hasScarf: boolean, top: number): Rect[] {
  const r: Rect[] = []
  if (hat === 'santa') {
    r.push(
      [3, top - 1.8, 8, 1.6, '#D7263D'], [9, top - 2.6, 2.4, 1, '#D7263D'], [11, top - 3, 1.2, 0.8, '#D7263D'],
      [2.6, top - 0.5, 8.8, 0.7, '#FFFFFF'], [11.8, top - 3.5, 1.3, 1.3, '#FFFFFF'],
    )
  } else if (hat === 'nightcap') {
    r.push(
      [3, top - 1.6, 8, 1.4, '#3C5BA9'], [9.5, top - 2.4, 2.2, 1, '#3C5BA9'], [11.4, top - 2.6, 1.4, 0.8, '#3C5BA9'],
      [2.8, top - 0.4, 8.4, 0.5, '#7D96D6'], [12.6, top - 3, 1.2, 1.2, '#F5D76E'],
    )
  } else if (hat === 'crown') {
    r.push(
      [4, top - 1.4, 6, 1.4, GOLD], [4, top - 2.1, 1, 0.7, GOLD], [6.5, top - 2.4, 1, 1, GOLD], [9, top - 2.1, 1, 0.7, GOLD],
      [6.7, top - 1.1, 0.6, 0.6, '#E5484D'],
    )
  }
  if (hasScarf) r.push([2, top + 4.7 - top * 0.2, 10, 0.8, '#C0392B'], [9, top + 5.5 - top * 0.2, 1, 1.4, '#C0392B'], [9, top + 6.6 - top * 0.2, 1, 0.3, '#F5D76E'])
  return r
}

// 闲着时每 70 帧（约 8 秒）挑一个小动作
export const IDLE_WINDOW = 70
export function idleAct(f: number): number {
  return (Math.floor(f / IDLE_WINDOW) * 7919) % 13
}

type Extra = {
  isWalking?: boolean
  isRunning?: boolean
  facing?: number
  busyFrames?: number // 当前状态持续了多少帧
  hoverFrames?: number
  workVariant?: 'keyboard' | 'laptop'
  helpers?: number
  helperAge?: number
  hat?: string | null
  hasScarf?: boolean
  affection?: number
  isNight?: boolean
  splatSide?: number // 撞墙在哪边
}

// ---------- 一帧 ----------

function frame(
  mood: string,
  f: number,
  hoverLook: number | null,
  swing = 0,
  landT = 0,
  extra: Extra = {},
): { rects: Rect[]; zs: Glyph[] } {
  const isHammer = mood === 'hammer'
  const ox = isHammer ? 1 : 4
  const oy = GROUND - 8
  const b = extra.busyFrames ?? 99
  let dx = 0
  let dy = 0
  let armL = 0
  let armR = 0
  let isBlink = f % 36 < 2
  let look = 0
  let bodyTop = 0 // 压扁时身体变矮
  let sink = 0 // 往输入框里缩（只露出上半身）
  let facing = 1 // -1 = 左右镜像（转身）
  let isUpsideDown = false
  let eyesMood = 'normal'
  let isWalkLegs = false
  let isKeyboard = false
  let hat = extra.hat ?? null
  const local: Rect[] = [] // 跟着小人身体动的
  const front: Rect[] = [] // 画在身体前面、也跟着动的（道具）
  const world: Rect[] = [] // 固定在画布上的
  const zs: Glyph[] = []
  const useLaptop = (t: number) => {
    const L = laptopScene(t, f)
    armL = L.armL
    armR = L.armR
    dx = L.dx
    front.push(...L.r)
    if (L.eyes) eyesMood = L.eyes
  }
  const sweat = () => local.push([12.6, 0.5 + (f % 10) * 0.25, 0.6, 0.9, TEAR])

  switch (mood) {
    case 'idle': {
      dy = Math.floor(f / 6) % 2 ? -0.5 : 0
      if (extra.isWalking) {
        // 散步一颠一颠；跑回家时腿倒腾得更快，身后扬灰
        dy = f % 2 ? -0.5 : 0
        isWalkLegs = true
        look = extra.facing ?? 0
        if (extra.isRunning) {
          armL = armR = f % 2 ? -1 : 0
          const back = (extra.facing ?? 0) < 0 ? 15 : -2
          world.push([ox + back, oy + 7.4, 0.8, 0.6, DUST_LIGHT], [ox + back + ((extra.facing ?? 0) < 0 ? 1.2 : -1.2), oy + 6.8, 0.6, 0.5, DUST_LIGHT])
        }
        break
      }
      if (hoverLook !== null) {
        look = hoverLook
        dx = hoverLook * 0.25
        armL = armR = -0.5
        if ((extra.hoverFrames ?? 0) > 25) {
          eyesMood = 'love'
          local.push([2.6, 4.3, 1.6, 0.5, BLUSH], [9.8, 4.3, 1.6, 0.5, BLUSH])
          const t = f % 16
          if (t < 12) world.push([ox + 13, oy - 1 - t * 0.3, 0.6, 0.5, PINK], [ox + 14, oy - 1 - t * 0.3, 0.6, 0.5, PINK], [ox + 12.8, oy - 0.5 - t * 0.3, 2, 0.5, PINK], [ox + 13.3, oy - t * 0.3, 1, 0.5, PINK])
        }
        break
      }
      const t = f % IDLE_WINDOW
      let act = idleAct(f)
      if (act === 0 && extra.isNight) act = 13 // 深夜：打哈欠
      if (act === 12 && (extra.affection ?? 0) < 15) act = 0 // 送花要够亲近才会
      switch (act) {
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
            for (let i = 0; i < 4; i++) world.push([ox - 1 - (t - 9) * 0.9 - (i % 2) * 0.6, oy + 2.5 + i * 0.6, 0.5, 0.5, DUST_LIGHT])
            zs.push([ox + 6.5, oy - 3, '!'])
          }
          break
        case 7: // 蹲低身子左右张望，再蹦起来（输入框是地面，不会钻进去）
          if (t < 24) {
            bodyTop = t < 3 ? t * 0.5 : 1.5
            armL = armR = 0.5
            look = t < 4 ? 0 : Math.floor(t / 5) % 2 ? -1 : 1
          } else if (t < 34) dy = JUMP[t - 24] ?? 0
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
        case 11: // 掏出电脑看一眼，敲几下
          if (t < 30) useLaptop(t)
          break
        case 12: // 送你一朵小花
          if (t < 26) {
            armR = -1
            front.push([13.3, -0.5, 0.4, 3, '#3FA34D'], [13.6, 0.8, 1, 0.5, '#3FA34D'])
            front.push([12.6, -1.6, 0.8, 0.8, PINK], [14, -1.6, 0.8, 0.8, PINK], [13.3, -2.3, 0.8, 0.8, PINK], [13.3, -0.9, 0.8, 0.8, PINK], [13.3, -1.6, 0.8, 0.8, GOLD])
            if (t > 4 && t < 22) {
              eyesMood = 'love'
              local.push([2.6, 4.3, 1.6, 0.5, BLUSH], [9.8, 4.3, 1.6, 0.5, BLUSH])
            }
          }
          break
        case 13: // 打哈欠，举个小月亮
          if (t < 24) {
            eyesMood = 'closed'
            armL = armR = -1.5
            if (t > 3 && t < 18) local.push([6, 3.8, 2, 1.6, INK], [6.4, 4.6, 1.2, 0.6, '#B0123E'])
            if (t >= 14) world.push([ox + 15, oy - 3, 2, 2.4, '#F5D76E'], [ox + 15.9, oy - 3, 1.1, 1.8, '#00000000'])
          }
          break
      }
      if (extra.isNight && hat === null) hat = 'nightcap'
      break
    }
    case 'squish':
      bodyTop = 1.5
      armL = armR = 1
      eyesMood = 'squish'
      break
    case 'held': // 被拎着/在空中：手举高，腿跟着甩
      armL = armR = -1.5
      eyesMood = 'wide'
      break
    case 'splat': { // 撞到边上：贴住压扁
      const side = extra.splatSide ?? 1
      bodyTop = 1
      dx = side * 0.75
      armL = armR = -1
      eyesMood = 'squish'
      zs.push([ox + (side > 0 ? 14 : -2), oy - 1, '✦'])
      break
    }
    case 'land': {
      if (landT > 5) {
        bodyTop = 1.5
        armL = armR = 1
        eyesMood = 'squish'
      } else if (landT > 2) dy = -0.75
      const spread = (10 - landT) * 0.45
      if (landT > 1) {
        world.push(
          [ox + 1 - spread, oy + 7.4 - spread * 0.25, 0.8, 0.6, DUST],
          [ox + 12.4 + spread, oy + 7.4 - spread * 0.25, 0.8, 0.6, DUST],
          [ox + 2.2 - spread * 0.6, oy + 7.8, 0.6, 0.4, DUST_LIGHT],
          [ox + 11.4 + spread * 0.6, oy + 7.8, 0.6, 0.4, DUST_LIGHT],
        )
      }
      break
    }
    case 'flip': { // 双击：蹲 → 起跳 → 空中倒过来 → 落地
      const t = b
      if (t < 2 || t >= 9) {
        bodyTop = 1
        eyesMood = 'squish'
      } else {
        dy = -([2, 4, 5.5, 6, 5.5, 4, 2][t - 2] ?? 0)
        isUpsideDown = t >= 4 && t <= 6
        armL = armR = -1.5
        eyesMood = 'happy'
      }
      break
    }
    case 'dizzy': {
      dx = [-0.5, 0, 0.5, 0][f % 4] ?? 0
      eyesMood = 'dizzy'
      for (let i = 0; i < 3; i++) {
        const a = f * 0.6 + (i * Math.PI * 2) / 3
        local.push([6.6 + Math.cos(a) * 5, -1.6 + Math.sin(a) * 0.9, 0.8, 0.8, GOLD])
      }
      break
    }
    case 'startle':
      dy = -2.5
      armL = armR = -1.5
      eyesMood = 'wide'
      zs.push([ox + 6.5, oy - 4.5, '!'])
      break
    case 'listen':
      dy = f % 6 < 3 ? 0.5 : 0
      eyesMood = 'listen'
      break
    case 'think': {
      dy = Math.floor(f / 9) % 2 ? -0.5 : 0
      eyesMood = 'up'
      const n = Math.floor(f / 3) % 4
      for (let i = 0; i < n; i++) world.push([16 + i * 1.6, 4, 1, 1, ORANGE])
      break
    }
    case 'work':
      if (b > 180) sweat()
      if (extra.workVariant === 'laptop') {
        useLaptop(b)
        break
      }
      isKeyboard = true
      eyesMood = 'down'
      armL = f % 2 ? 1 : 0
      armR = f % 2 ? 0 : 1
      break
    case 'hammer': {
      const phase = f % 6
      dy = phase === 3 ? 0.5 : 0
      eyesMood = 'focus'
      if (b > 180) local.push([1, 0.5 + (f % 10) * 0.25, 0.6, 0.9, TEAR])
      front.push(...hammer(phase))
      world.push(
        [ox + 16, oy + 5, 3.5, 3, WOOD], [ox + 16, oy + 5, 3.5, 0.5, WOOD_DARK],
        [ox + 17.5, oy + 4, 0.5, 1, STEEL], [ox + 17.1, oy + 3.75, 1.3, 0.4, STEEL_LIGHT],
      )
      if (phase === 3) {
        world.push([ox + 19.4, oy + 3, 0.6, 0.6, GOLD], [ox + 16.2, oy + 2.4, 0.6, 0.6, GOLD], [ox + 18.8, oy + 0.6, 0.6, 0.6, GOLD])
      }
      break
    }
    case 'search': { // 举着放大镜左右扫
      if (b > 180) sweat()
      const lx = 7 + Math.sin(f * 0.45) * 3
      armR = -1
      look = lx < 7 ? -1 : 1
      front.push(...magnifier(lx))
      break
    }
    case 'web': { // 头顶竖起小天线，往两边发信号
      eyesMood = 'up'
      armL = f % 2 ? 0.5 : 0
      armR = f % 2 ? 0 : 0.5
      front.push([6.6, -4.2, 0.8, 4.2, STEEL], [6.2, -5.1, 1.6, 1.2, '#E5484D'])
      for (let k = 0; k < 2; k++) {
        const d = ((f + k * 3) % 6) * 0.7 + 1
        world.push([ox + 6.6 - d, oy - 5.2, 0.4, 1.2, TEAR], [ox + 7.4 + d, oy - 5.2, 0.4, 1.2, TEAR])
      }
      break
    }
    case 'test': { // 摇着试管等结果
      armR = -1
      look = 1
      const tilt = f % 4 < 2 ? 0 : 0.3
      front.push([13.1 + tilt, -0.6, 0.9, 1, '#DDF0FF'], [12.7 + tilt, 0.4, 1.7, 2.2, '#7BD88F'], [12.7 + tilt, 0.4, 1.7, 0.3, '#DDF0FF'])
      const bub = f % 5
      world.push([ox + 13.6, oy - 0.8 - bub * 0.5, 0.4, 0.4, '#7BD88F'])
      break
    }
    case 'testPass': // 举绿色对勾，开心跳
      dy = JUMP[f % JUMP.length] ?? 0
      armL = -1
      armR = -1.5
      eyesMood = 'happy'
      front.push(...sign(), [11.8, -3.8, 0.8, 0.8, GREEN], [12.5, -3.1, 0.8, 0.8, GREEN], [13.2, -3.8, 0.8, 0.8, GREEN], [13.9, -4.5, 0.8, 0.8, GREEN], [14.6, -5.2, 0.8, 0.8, GREEN])
      break
    case 'testFail': // 举红叉，另一只手挠头
      armR = -1.5
      armL = f % 2 ? -2.2 : -1.6
      eyesMood = 'sad'
      sweat()
      front.push(...sign(), [11.8, -5, 0.8, 0.8, RED], [14.2, -5, 0.8, 0.8, RED], [12.6, -4.2, 0.8, 0.8, RED], [13.4, -4.2, 0.8, 0.8, RED], [11.8, -3.4, 0.8, 0.8, RED], [14.2, -3.4, 0.8, 0.8, RED])
      break
    case 'stamp': { // 盖章：举起 → 啪 → 纸上留个红印
      world.push([ox + 14, oy + 7, 6, 1, PAPER])
      if (b >= 7) world.push([ox + 15.4, oy + 7.2, 3.2, 0.6, RED])
      if (b < 6) {
        armR = -1.5
        eyesMood = 'focus'
        look = 1
        const lift = (b % 2) * 0.4
        front.push([15.5, -2.4 - lift, 1, 1.8, WOOD_DARK], [14.5, -0.6 - lift, 3, 1, RED])
      } else if (b < 7) {
        armR = 1
        bodyTop = 1
        eyesMood = 'squish'
        front.push([15.5, 4.2, 1, 1.8, WOOD_DARK], [14.5, 6, 3, 1, RED])
        zs.push([ox + 18, oy + 2, '!'])
      } else {
        eyesMood = 'happy'
        dy = b < 12 ? (JUMP[b - 7] ?? 0) : 0
      }
      break
    }
    case 'ask': { // 举“？”牌子，看着你跺脚
      eyesMood = 'wide'
      armR = -1.5
      isWalkLegs = f % 4 < 2
      const lift = f % 6 < 3 ? 0 : -0.3
      front.push(...sign(lift))
      front.push(
        [12.4, -5.1 + lift, 2.2, 0.6, ORANGE], [14.2, -4.6 + lift, 0.6, 0.9, ORANGE],
        [13.2, -3.8 + lift, 1, 0.6, ORANGE], [13.2, -2.9 + lift, 0.8, 0.5, ORANGE],
      )
      break
    }
    case 'trip': { // 被打断：绊一跤 → 趴着 → 爬起来拍拍灰
      if (b < 3) {
        dx = b * 0.6
        armL = armR = -1
        eyesMood = 'wide'
      } else if (b < 11) {
        bodyTop = 3
        dx = 1.5
        armL = armR = 2
        eyesMood = 'dizzy'
        if (b < 6) world.push([ox + 1, oy + 7, 1, 0.6, DUST], [ox + 14, oy + 7, 1, 0.6, DUST])
      } else if (b < 17) {
        bodyTop = 3 - (b - 11) * 0.5
        dx = 1.5 - (b - 11) * 0.25
        eyesMood = 'squish'
      } else {
        armL = b % 2 ? 1 : 0
        armR = b % 2 ? 0 : 1
        eyesMood = 'closed'
        if (b % 2) world.push([ox + 2, oy + 5, 0.5, 0.5, DUST_LIGHT], [ox + 12, oy + 5.5, 0.5, 0.5, DUST_LIGHT])
      }
      break
    }
    case 'greet': // 早上好：两只手轮流挥，蹦一蹦
      dy = JUMP[f % JUMP.length] ?? 0
      armL = Math.floor(f / 2) % 2 ? -1.5 : -0.5
      armR = Math.floor(f / 2) % 2 ? -0.5 : -1.5
      eyesMood = 'happy'
      zs.push([ox + 14.5, oy - 3, 'hi!'])
      break
    case 'party':
    case 'happy':
    case 'pet':
      dy = JUMP[f % JUMP.length] ?? 0
      armL = Math.floor(f / 2) % 2 ? -1 : 0
      armR = Math.floor(f / 2) % 2 ? 0 : -1
      eyesMood = 'happy'
      if (mood === 'happy') {
        const spots: [number, number][] = [[1, 3], [19, 2], [11, 0], [20, 7], [0, 8]]
        spots.forEach(([x, y], i) => {
          if ((f + i * 2) % 5 < 3) world.push([x, y + 0.5, 1.5, 0.5, GOLD], [x + 0.5, y, 0.5, 1.5, GOLD])
        })
      } else if (mood === 'pet') {
        ;[5, 10, 15].forEach((x, i) => {
          const t = (f + i * 8) % 24
          if (t > 18) return
          const y = 6 - t * 0.3
          world.push([x, y, 0.6, 0.5, PINK], [x + 1, y, 0.6, 0.5, PINK], [x - 0.2, y + 0.5, 2, 0.5, PINK], [x + 0.2, y + 1, 1.2, 0.5, PINK], [x + 0.5, y + 1.5, 0.6, 0.5, PINK])
        })
      } else {
        armL = armR = -1.5 // 礼花另在整个舞台上撒
      }
      break
    case 'sad':
      dx = f % 2 ? 0.25 : -0.25
      eyesMood = 'sad'
      local.push([4, 4 + (f % 8) * 0.3, 0.5, 0.75, TEAR], [9.5, 4 + ((f + 4) % 8) * 0.3, 0.5, 0.75, TEAR])
      break
    case 'sleep':
      dy = Math.floor(f / 10) % 2 ? 0.5 : 0
      eyesMood = 'closed'
      if (extra.isNight && hat === null) hat = 'nightcap'
      for (let i = 0; i < 3; i++) {
        const t = (f + i * 10) % 30
        zs.push([ox + 14 + t * 0.12, oy - 1 - t * 0.2, i === 1 ? 'Z' : 'z'])
      }
      break
  }

  // 帮手分身：站在小人左边一起干活，刚出来时“噗”一团烟
  const helpers = Math.min(3, extra.helpers ?? 0)
  for (let i = 0; i < helpers; i++) {
    const mx = ox - 7 * (i + 1)
    world.push(...mini(mx, oy + 4, f, i))
    if ((extra.helperAge ?? 99) < 5) world.push(...puff(mx, oy + 4, extra.helperAge ?? 0))
  }

  const body: Rect[] = [
    bodyTop ? [1.5, bodyTop, 11, 6 - bodyTop, ORANGE] : [2, 0, 10, 6, ORANGE],
    [0, 2 + armL, 2, 2, ORANGE],
    [12, 2 + armR, 2, 2, ORANGE],
    ...eyes(eyesMood, isBlink, look).map(([x, y, w, hh, c]): Rect => [x, y + Math.max(0, bodyTop - 1), w, hh, c]),
    ...local,
    ...outfit(hat, extra.hasScarf ?? false, bodyTop),
    ...front,
  ]
  const legs: Rect[] = [[3, 6, 1, 2, ORANGE], [5, 6, 1, 2, ORANGE], [8, 6, 1, 2, ORANGE], [10, 6, 1, 2, ORANGE]]
  // 跳起来时腿跟着身体走，平时腿站在地上
  const isAir = mood === 'held' || mood === 'flip'
  const legLift = (dy < 0 ? dy : 0) + sink
  const mirror = ([x, y, w, hh, c]: Rect): Rect => (facing === -1 ? [14 - x - w, y, w, hh, c] : [x, y, w, hh, c])
  const flipY = ([x, y, w, hh, c]: Rect): Rect => (isUpsideDown ? [x, 8 - y - hh, w, hh, c] : [x, y, w, hh, c])
  const keyboard: Rect[] = isKeyboard
    ? [
        [-0.5, 6.5, 15, 1.25, LAPTOP_DARK],
        ...[0, 1, 2, 3, 4, 5, 6].map((i): Rect => [1 + i * 2, 6.75, 0.75, 0.75, (f + i * 3) % 4 === 0 ? '#F0F2F5' : '#9AA3AF']),
      ]
    : []

  const rects: Rect[] = [
    ...world,
    ...legs.map(flipY).map(([x, y, w, hh, c], i): Rect => [
      ox + dx + x + (mood === 'held' ? swing * (i % 2 ? 1 : 0.7) : 0),
      oy + (isAir ? dy : legLift) + y + (isWalkLegs && i % 2 === f % 2 ? -0.75 : 0),
      w,
      hh,
      c,
    ]),
    ...body.map(mirror).map(flipY).map(([x, y, w, hh, c]): Rect => [ox + dx + x, oy + dy + sink + y, w, hh, c]),
    ...keyboard.map(([x, y, w, hh, c]): Rect => [ox + x, oy + y, w, hh, c]),
  ]
  return { rects: rects.filter(r => !r[4].endsWith('00000000')), zs }
}

// 舞台级的特效（雪花、礼花、星星），坐标是整个舞台的像素
function stage(s: State, mood: string, W: number, H: number, isSnow: boolean, busy: number): { rects: Rect[]; zs: Glyph[] } {
  const rects: Rect[] = []
  const zs: Glyph[] = []
  if (isSnow) {
    const n = Math.max(4, Math.round(W / 14))
    for (let i = 0; i < n; i++) {
      const y = (s.f * 0.35 + i * 9.7) % H
      const x = ((i * 37.3) % W) + Math.sin((s.f + i * 11) * 0.15) * 1.5
      rects.push([x, y, 0.6, 0.6, '#DDE6F0'])
    }
  }
  if (mood === 'party' && busy < 45) {
    for (let i = 0; i < 28; i++) {
      const y = busy * 0.9 - 6 + ((i * 7.3) % 14)
      if (y < 0 || y > H) continue
      const x = ((i * 53.7) % W) + Math.sin((busy + i) * 0.5) * 1.2
      rects.push([x, y, i % 3 ? 0.8 : 0.5, i % 3 ? 0.5 : 0.9, CONFETTI[i % CONFETTI.length] ?? GOLD])
    }
  }
  if (s.star) {
    const twinkle = s.f % 8 < 4
    const sx = s.star.x
    const sy = H - 2.2
    rects.push([sx + 0.6, sy, 0.8, 2, GOLD], [sx, sy + 0.6, 2, 0.8, GOLD], [sx + 0.7, sy + 0.7, 0.6, 0.6, '#FFF4C2'])
    if (twinkle) rects.push([sx + 2.2, sy - 0.8, 0.4, 0.4, '#FFF4C2'])
  }
  if (s.starGotF && s.f - s.starGotF < 8) {
    const t = s.f - s.starGotF
    zs.push([W - 34, H - 12 - t * 0.8, '+1 ★'])
  }
  return { rects, zs }
}

// ---------- 组件 ----------

const START: State = {
  f: 0, look: 0, isHover: false, isPressed: false, clicks: [], dizzyUntil: 0,
  ox: 0, oy: 0, vx: 0, vy: 0, grab: null, isThrown: false, splatUntil: 0, landT: 0,
  wx: 0, wTarget: 0, isRunning: false, lastMood: 'idle', moodSinceF: 0, hoverSinceF: 0, flips: 0, startleUntil: 0,
  flipStart: -100, lastHelpers: 0, helpersSinceF: 0, star: null, starGotF: 0,
}

const TICK_MS = 33
const DRAG_FOLLOW = 0.55 // 每一跳追上鼠标的比例：小于 1 有点“分量感”，鼠标停了它也会跟上
const SPRING = 0.14 // 回家的弹簧
const DAMPING = 0.76
const SNAP = 0.12
const GRAVITY = 0.32 // 甩出去之后往下掉
const THROW_SPEED = 1.8 // 松手前 0.1 秒里鼠标比这快（像素/跳）算“甩出去”
const FLING_WINDOW_MS = 110
const WALK_SPEED = 0.3 // 散步速度（像素/跳）
const RUN_SPEED = 1.4 // 跑回家（离得远跑得更快，一两秒内到家）
const STAR_LIFE = 600 // 星星在地上待多久（帧，约 1 分钟）
const MAX_THROW = 7 // 甩出去的最大速度

const clamp = (v: number, m: number) => Math.max(-m, Math.min(m, v))

// 定时器和鼠标回调只注册一次，用这里读到最新的 props
const latest = new WeakMap<object, Props>()
// 最新的状态，同步保存：surface.state 要到下次画的时候才更新，
// 同一帧里先松手再来一个 move（或计时器），读到旧状态会把“抓着”又写回去，看起来就像粘在鼠标上
const live = new WeakMap<object, State>()

const Pet: ClientModule<Props, State> = (props, surface) => {
  const { Box, Text } = surface.elements
  const now = () => live.get(surface) ?? surface.state ?? START
  const patch = (next: Partial<State>) => {
    const st = { ...now(), ...next }
    live.set(surface, st)
    surface.setState(st)
  }
  latest.set(surface, props)
  const pr = () => latest.get(surface) ?? props

  // 舞台（像素）和“家”的位置：画布左上角在舞台里的坐标
  const stageW = () => pr().cols / SCALE
  const stageH = () => (pr().rows * 2) / SCALE
  const home = () => ({ x: stageW() - WIDTH - RIGHT_MARGIN, y: stageH() - ROWS * 2 })
  const minOx = () => -home().x - 3 // 身体贴着左边
  const maxOx = () => RIGHT_MARGIN + 3 // 身体贴着右边
  const toPx = (ev: { x: number; y: number; fine?: { x: number; y: number } }) => ({
    x: (ev.fine?.x ?? ev.x + 0.5) / SCALE,
    y: ((ev.fine?.y ?? ev.y + 0.5) * 2) / SCALE,
  })
  const isOnPet = (p: { x: number; y: number }, st: State) => {
    const hm = home()
    const bx = hm.x + st.ox + st.wx + 4
    const by = hm.y + st.oy + ROWS * 2 - 8
    return p.x >= bx - 1 && p.x <= bx + 15 && p.y >= by - 1 && p.y <= by + 9
  }
  const isOnStar = (p: { x: number; y: number }, st: State) =>
    st.star !== null && Math.abs(p.x - (st.star.x + 1)) < 3 && p.y > stageH() - 6

  if (surface.state === undefined) {
    let tick = 0 // 每个实例自己的计数，不放进 state，免得每 33ms 都重画
    let samples: { x: number; y: number; t: number }[] = [] // 拖动时鼠标最近的位置，用来算甩的速度
    surface.every(TICK_MS, () => {
      const st = now()
      if (surface.isMotionReduced && !st.grab && st.ox === 0 && st.oy === 0 && !st.isThrown) return
      tick += 1
      const isSpriteStep = tick % 3 === 0
      const next: Partial<State> = {}
      let isMoving = false
      const p = pr()

      if (st.grab?.isDragging) {
        const ox = st.ox + (st.grab.tx - st.ox) * DRAG_FOLLOW
        const oy = st.oy + (st.grab.ty - st.oy) * DRAG_FOLLOW
        const vx = ox - st.ox
        const isFlip = Math.abs(vx) > 0.8 && Math.sign(vx) !== Math.sign(st.vx) && st.vx !== 0
        if (Math.abs(vx) > 0.01 || Math.abs(oy - st.oy) > 0.01) {
          Object.assign(next, { ox, oy, vx, vy: oy - st.oy, flips: st.flips + (isFlip ? 1 : 0) })
          isMoving = true
        }
      } else if (st.isThrown && !st.grab) {
        // 甩出去：重力往下掉，撞到左右边就贴住弹回来，落地后跑回家
        let { ox, oy, vx, vy } = st
        vy += GRAVITY
        vx *= 0.985
        ox += vx
        oy += vy
        if (ox < minOx() || ox > maxOx()) {
          const side = ox > maxOx() ? 1 : -1
          ox = side > 0 ? maxOx() : minOx()
          vx = -vx * 0.3
          vy = Math.min(vy, 0.5)
          next.splatUntil = st.f + 4
          next.look = side
        }
        if (oy < -home().y) {
          // 撞到顶上（舞台上沿），弹下来
          oy = -home().y
          vy = Math.abs(vy) * 0.3
        }
        if (oy >= 0) {
          oy = 0
          if (vy > 2) vy = -vy * 0.3 // 重重落地弹一下
          else {
            // 落稳：从这里跑回家
            Object.assign(next, { isThrown: false, landT: 10, vx: 0, vy: 0, ox: 0, oy: 0, wx: st.wx + ox, wTarget: 0, isRunning: Math.abs(st.wx + ox) > 1 })
            if (st.flips >= 4) next.dizzyUntil = st.f + 34
            ox = 0
          }
        }
        if (next.isThrown === undefined) Object.assign(next, { ox, oy, vx, vy })
        isMoving = true
      } else if (!st.grab?.isDragging && (st.ox !== 0 || st.oy !== 0)) {
        // 轻轻松手：横向被弹簧吸回家，竖向往下掉；输入框是地面，落上去压扁一下，绝不沉下去
        const vx = (st.vx - st.ox * SPRING) * DAMPING
        let vy = st.oy < 0 ? st.vy + GRAVITY : 0
        const ox = st.ox + vx
        let oy = Math.min(0, st.oy + vy)
        let landT = st.landT
        if (oy === 0 && st.oy < 0) {
          if (vy > 2.5) vy = -vy * 0.25 // 摔得重，小弹一下
          else vy = 0
          if (st.vy > 1) landT = 10
          oy = vy < 0 ? vy : 0
        }
        if (oy === 0 && Math.abs(ox) < SNAP * 6 && Math.abs(vx) < SNAP * 4) {
          Object.assign(next, { ox: 0, oy: 0, vx: 0, vy: 0, landT: landT || 10, flips: 0 })
          if (st.flips >= 4) next.dizzyUntil = st.f + 34
        } else Object.assign(next, { ox, oy, vx, vy, landT })
        isMoving = true
      }
      if (st.landT > 0) {
        next.landT = (next.landT ?? st.landT) - 1
        isMoving = true
      }

      // 状态什么时候变的；帮手什么时候冒出来的
      if (p.mood !== st.lastMood) Object.assign(next, { lastMood: p.mood, moodSinceF: st.f })
      const helpers = p.helpers ?? 0
      if (helpers !== st.lastHelpers) Object.assign(next, { lastHelpers: helpers, helpersSinceF: helpers > st.lastHelpers ? st.f : st.helpersSinceF })

      // 散步 / 跑回家
      const isFree = !st.grab && st.ox === 0 && st.oy === 0 && !st.isThrown && st.landT === 0 && !st.isHover
      let wTarget = st.wTarget
      if (st.isRunning || p.mood !== 'idle' || !isFree) wTarget = 0
      else if (isSpriteStep && st.f % IDLE_WINDOW === 0 && idleAct(st.f) === 8 && st.wx === 0) {
        wTarget = -Math.min(Math.max(0, home().x + 2), 12 + ((st.f * 31) % 34))
      }
      if (st.landT === 0 && !st.isThrown && (st.wx !== wTarget || wTarget !== st.wTarget)) {
        const speed = st.isRunning ? Math.max(RUN_SPEED, Math.abs(st.wx) / 40) : p.mood === 'idle' ? WALK_SPEED : WALK_SPEED * 3
        const d = wTarget - st.wx
        const wx = Math.abs(d) <= speed ? wTarget : st.wx + Math.sign(d) * speed
        Object.assign(next, { wx, wTarget: wx === wTarget && wTarget !== 0 ? 0 : wTarget })
        if (wx === 0) next.isRunning = false
        isMoving = true
      }

      // 星星：闲着时偶尔掉一颗在地上，放久了会消失
      if (isSpriteStep) {
        if (st.star && st.f - st.star.bornF > STAR_LIFE) next.star = null
        else if (!st.star && p.mood === 'idle' && st.f % 300 === 150 && ((st.f * 2654435761) >>> 0) % 3 === 0) {
          const span = Math.max(10, home().x - 4)
          next.star = { x: 4 + ((st.f * 97) % span), bornF: st.f }
        }
      }

      if (isSpriteStep && surface.isWindowFocused && !surface.isMotionReduced) next.f = (st.f + 1) % 1000000
      if (isMoving || Object.keys(next).length > 0) patch(next)
    })

    surface.onPointer(ev => {
      const st = now()
      const p = toPx(ev)
      const hm = home()

      if (st.grab) {
        // 抓着的时候 app 会把鼠标一直交给小人直到松开；要是松开那一下丢了，后面的 move 不再带按钮，就当已经松手
        const isLostUp = ev.type === 'move' && ev.button === undefined
        if (ev.type === 'move' && !isLostUp) {
          const t = Date.now()
          samples = [...samples.filter(s => t - s.t < 200), { x: p.x, y: p.y, t }]
          const dist = Math.hypot(p.x - st.grab.sx, p.y - st.grab.sy)
          const isDragging = st.grab.isDragging || dist > 1.5
          if (!isDragging) return
          // 只记下鼠标要它去哪；计时器每一跳追过去，鼠标停了它也会贴上来
          const tx = Math.max(minOx(), Math.min(maxOx(), p.x - st.grab.x - hm.x))
          const ty = Math.max(-hm.y, Math.min(0, p.y - st.grab.y - hm.y))
          return patch({ grab: { ...st.grab, isDragging, tx, ty }, isPressed: false, landT: 0 })
        }
        if (ev.type === 'up' || isLostUp) {
          if (st.grab.isDragging) {
            // 甩的速度看松手前一小段时间里鼠标本身怎么动，不看小人慢半拍的位置
            const t = Date.now()
            const recent = samples.filter(s => t - s.t < FLING_WINDOW_MS)
            samples = []
            const a = recent[0]
            const b = recent[recent.length - 1]
            const ticks = a && b ? Math.max(1, (b.t - a.t) / TICK_MS) : 1
            const vx = a && b && b !== a ? (b.x - a.x) / ticks : 0
            const vy = a && b && b !== a ? (b.y - a.y) / ticks : 0
            // 用力甩 → 飞出去撞墙；拖得很远再放 → 掉下来跑回家；轻轻放 → 落回输入框、吸回家
            if (Math.hypot(vx, vy) > THROW_SPEED || st.ox < -30) {
              return patch({ grab: null, isPressed: false, isThrown: true, vx: clamp(vx * 1.3, MAX_THROW), vy: clamp(vy * 1.3, MAX_THROW) })
            }
            return patch({ grab: null, isPressed: false, vx: st.vx, vy: Math.min(0, st.vy) })
          }
          if (isLostUp) return patch({ grab: null, isPressed: false })
          // 点击：双击翻跟头；连点 4 下转晕；单击摸摸头
          const last = st.clicks[st.clicks.length - 1]
          const isDouble = last !== undefined && st.f - last <= 3
          const clicks = [...st.clicks.filter(c => st.f - c < 15), st.f]
          if (clicks.length >= 4) return patch({ grab: null, isPressed: false, clicks: [], dizzyUntil: st.f + 30 })
          const isAsleep = pr().mood === 'sleep'
          patch({
            grab: null, isPressed: false, clicks,
            startleUntil: isAsleep ? st.f + 8 : st.startleUntil,
            flipStart: isDouble && !isAsleep ? st.f : st.flipStart,
          })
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
      if (ev.type === 'down' && ev.button !== 'right') {
        if (isOnStar(p, st)) {
          // 捡星星
          patch({ star: null, starGotF: st.f })
          surface.post({ type: 'star' })
          return
        }
        if (!isOnPet(p, st)) return
        // 散步途中被抓住：把走出去的距离并进拖动偏移，松手后弹回真正的家
        samples = []
        const ox = st.ox + st.wx
        patch({
          isPressed: true, ox, wx: 0, wTarget: 0, isRunning: false, isThrown: false, flips: 0,
          grab: { x: p.x - (hm.x + ox), y: p.y - (hm.y + st.oy), sx: p.x, sy: p.y, tx: ox, ty: st.oy, isDragging: false },
        })
      }
    })
    surface.setState(START)
  }

  const s = now()
  const isFlying = !s.grab && (s.ox !== 0 || s.oy !== 0)
  const flipT = s.f - s.flipStart
  const mood = s.grab?.isDragging || (isFlying && s.f >= s.splatUntil)
    ? 'held'
    : s.f < s.splatUntil
      ? 'splat'
      : s.landT > 0
        ? 'land'
        : s.isPressed
          ? 'squish'
          : s.f < s.startleUntil
            ? 'startle'
            : flipT >= 0 && flipT < 11
              ? 'flip'
              : s.f < s.dizzyUntil
                ? 'dizzy'
                : props.mood
  const isSeason = isHolidaySeason()
  const isNight = isLateNight()
  const stars = props.stars ?? 0
  const swing = Math.max(-1.5, Math.min(1.5, -s.vx * 0.6))
  const isWalking = s.wx !== s.wTarget || (s.isRunning && s.wx !== 0)
  const { rects, zs } = frame(mood === 'idle' || mood === 'flip' ? mood : mood, s.f, s.isHover ? s.look : null, swing, s.landT, {
    isWalking,
    isRunning: s.isRunning,
    facing: s.isRunning ? -Math.sign(s.wx) : Math.sign(s.wTarget - s.wx),
    busyFrames: mood === 'flip' ? flipT : s.f - s.moodSinceF,
    hoverFrames: s.f - s.hoverSinceF,
    // 每次开始干活随机挑：敲键盘，或者从背后掏出笔记本
    workVariant: ((s.moodSinceF * 2654435761) >>> 0) % 2 ? 'laptop' : 'keyboard',
    helpers: props.helpers ?? 0,
    helperAge: s.f - s.helpersSinceF,
    hat: isSeason ? 'santa' : stars >= 30 ? 'crown' : null,
    hasScarf: stars >= 10,
    affection: props.affection ?? 0,
    isNight,
    splatSide: s.look >= 0 ? 1 : -1,
  })
  const hm = home()
  const bx = hm.x + s.ox + s.wx
  const by = hm.y + s.oy
  const fx = stage(s, mood, stageW(), stageH(), isSeason, s.f - s.moodSinceF)

  const box = (x: number, y: number, w: number, hh: number, c: string) => (
    <Box position="absolute" left={x * SCALE} top={(y / 2) * SCALE} width={w * SCALE} height={(hh / 2) * SCALE} backgroundColor={c} />
  )
  const glyph = (x: number, y: number, text: string, color = DUST) => (
    <Box position="absolute" left={x * SCALE} top={(y / 2) * SCALE}>
      <Text color={color} bold>{text}</Text>
    </Box>
  )

  return (
    <Box position="relative" width={props.cols} height={props.rows}>
      {fx.rects.map(([x, y, w, hh, c]) => box(x, y, w, hh, c))}
      {rects.map(([x, y, w, hh, c]) => box(bx + x, by + y, w, hh, c))}
      {zs.map(([x, y, t]) => glyph(bx + x, by + y, t))}
      {fx.zs.map(([x, y, t]) => glyph(x, y, t, GOLD))}
    </Box>
  )
}

export default Pet
