import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Bond, Mood, PetState } from '../types'

const OLD_PANE = 'pixel-pet'
const SLEEP_AFTER_MS = 3 * 60 * 1000
const LONG_TURN_MS = 60 * 1000 // 超过这么久的活干完，放礼花
const HAMMER_TOOLS = new Set(['Edit', 'Write', 'MultiEdit', 'NotebookEdit'])
const SEARCH_TOOLS = new Set(['Read', 'Grep', 'Glob', 'LS', 'NotebookRead'])
const WEB_TOOLS = new Set(['WebSearch', 'WebFetch'])
const HELPER_TOOLS = new Set(['Agent', 'Task'])
const TEST_COMMAND = /\b(npm|pnpm|yarn|bun)\s+(run\s+)?test\b|\b(jest|vitest|pytest|mocha|playwright\s+test)\b|\b(go|cargo|swift|dotnet)\s+test\b|\bxcodebuild\b.*\btest\b/
const COMMIT_COMMAND = /\bgit\s+commit\b/

const pet = atom({ plugin: 'pixel-pet', key: 'pet' } as const, { mood: 'idle', since: 0, running: 0 } as PetState, {
  shape: 'pet-1',
})
const hidden = atom({ plugin: 'pixel-pet', key: 'hidden' } as const, false)
const bond = atom({ plugin: 'pixel-pet', key: 'bond' } as const, { affection: 0, stars: 0 } as Bond)

type Api = EngineInterface

function setMood($: Api, mood: Mood, extra: Partial<PetState> = {}) {
  return update($, pet, s => ({ ...s, ...extra, mood, since: Date.now() }))
}

// 一次性的状态（开心、难过、盖章……）过一会儿自动回去
function settleLater($: Api, mood: Mood, ms: number) {
  $.clock.after(ms, () => {
    void settle($, mood, ms)
  })
}

async function settle($: Api, mood: Mood, ms: number) {
  const s = await read($, pet)
  if (s.mood !== mood) return
  const left = ms - (Date.now() - s.since)
  if (left > 50) return settleLater($, mood, left) // 期间又被续上了，晚点再看
  await setMood($, s.running > 0 ? 'work' : s.inTurn ? 'think' : 'idle')
}

function flash($: Api, mood: Mood, ms: number, extra: Partial<PetState> = {}) {
  settleLater($, mood, ms)
  return setMood($, mood, extra)
}

async function maybeSleep($: Api) {
  const s = await read($, pet)
  if (s.mood === 'idle' && Date.now() - s.since > SLEEP_AFTER_MS) await setMood($, 'sleep')
}

// 好感度和星星：跨对话记住
async function addBond($: Api, field: keyof Bond) {
  const b = await update($, bond, v => ({ ...v, [field]: v[field] + 1 }))
  await $.store.set('bond', b)
}

function today() {
  const d = new Date()
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`
}

function moodForTool(tool: string, command: string): Mood {
  if (HAMMER_TOOLS.has(tool)) return 'hammer'
  if (SEARCH_TOOLS.has(tool)) return 'search'
  if (WEB_TOOLS.has(tool)) return 'web'
  if (tool === 'Bash' && TEST_COMMAND.test(command)) return 'test'
  return 'work'
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({ name: 'pet', description: '让趴在输入框上的 Claude 小人出来或去休息' })
    await update($, pet, (s): PetState => ({ ...s, mood: 'idle', since: Date.now(), running: 0, helpers: 0, inTurn: false }))
    void $.ui.close({ id: OLD_PANE }).catch(() => undefined)

    const saved = (await $.store.get('bond')) as Bond | undefined
    if (saved) await update($, bond, () => ({ affection: saved.affection ?? 0, stars: saved.stars ?? 0 }))

    // 早上第一次见面，挥手打招呼（一天一次）
    const hour = new Date().getHours()
    if (hour >= 5 && hour < 11 && (await $.store.get('lastGreet')) !== today()) {
      await $.store.set('lastGreet', today())
      await flash($, 'greet', 3500)
    }

    $.clock.every(20_000, () => {
      void maybeSleep($)
    })

    return next(e)
  })

  on('command.run', { command: 'pet' }, async $ => {
    const isNowHidden = await update($, hidden, h => !h)
    return { text: isNowHidden ? 'Claude 小人去休息了，再输入 /pet 叫它回来。' : 'Claude 小人出来啦。' }
  })

  on('turn.start', async ($, e, next) => {
    if (!e.agentId) await setMood($, 'think', { running: 0, tool: undefined, inTurn: true })
    return next(e)
  })

  on('tool.call', async ($, e, next) => {
    const command = e.tool === 'Bash' ? e.command : ''
    const isHelper = HELPER_TOOLS.has(e.tool)
    const mood = moodForTool(e.tool, command)
    await update($, pet, (s): PetState => ({
      ...s,
      mood,
      tool: e.tool,
      running: s.running + 1,
      helpers: (s.helpers ?? 0) + (isHelper ? 1 : 0),
      since: Date.now(),
    }))
    const ran = await next(e)
    const isFailed = ran.deny === undefined && ran.isError === true
    const s = await update($, pet, s => ({
      ...s,
      running: Math.max(0, s.running - 1),
      helpers: Math.max(0, (s.helpers ?? 0) - (isHelper ? 1 : 0)),
    }))

    if (mood === 'test') await flash($, isFailed ? 'testFail' : 'testPass', isFailed ? 4000 : 3000, { tool: e.tool })
    else if (isFailed) await flash($, 'sad', 6000, { tool: e.tool })
    else if (e.tool === 'Bash' && COMMIT_COMMAND.test(command)) await flash($, 'stamp', 2600)
    else if (s.running === 0 && ['work', 'hammer', 'search', 'web'].includes(s.mood)) await setMood($, 'think')
    return ran
  }).catch(($, e, next) => next(e)) // 小人出问题也不挡工具

  on('turn.complete', async ($, e, next) => {
    const done = await next(e)
    if (!e.agentId) {
      const end = { running: 0, helpers: 0, inTurn: false }
      if (e.reason === 'error' || e.reason === 'refusal') await flash($, 'sad', 8000, end)
      else if (e.isAborted) await flash($, 'trip', 2600, end) // 被你打断：绊一跤
      else if (e.durationMs > LONG_TURN_MS) await flash($, 'party', 5000, end) // 大活干完：放礼花
      else await flash($, 'happy', 5000, end)
    }
    return done
  })

  // 等你批准或回答：举“？”牌子看着你
  on('session.state', async ($, e, next) => {
    const s = await read($, pet)
    if (e.status === 'waiting' && s.mood !== 'ask') await setMood($, 'ask')
    else if (e.status !== 'waiting' && s.mood === 'ask') {
      await setMood($, s.running > 0 ? 'work' : e.status === 'busy' ? 'think' : 'idle')
    }
    return next(e)
  }).catch(($, e, next) => next(e))

  // 你在输入框打字：小人低头看着，打完 2 秒后回去
  on('prompt.change', async ($, e, next) => {
    const s = await read($, pet)
    if (s.mood === 'idle' || s.mood === 'sleep' || s.mood === 'listen') {
      const isNew = s.mood !== 'listen'
      await setMood($, 'listen')
      if (isNew) settleLater($, 'listen', 2000)
    }
    return next(e)
  }).catch(($, e, next) => next(e))

  // 小人那边发来的：摸头、捡到星星
  on('ui.message', async ($, e, next) => {
    const data = e.data as { type?: unknown } | null
    if (e.element === 'pet' && data?.type === 'pat') {
      await flash($, 'pet', 3000)
      await addBond($, 'affection')
    }
    if (e.element === 'pet' && data?.type === 'star') await addBond($, 'stars')
    return next(e)
  })

  // 趴在原生输入框的上沿：右侧一个不占位的格子，里面的小人浮在输入框上方
  on('ui.render', { component: 'BesidePrompt' }, async ($, e, next) => {
    if (await read($, hidden)) return next(e)
    const el = $.ui.resolve(e)
    if (!('Client' in el)) return next(e)
    const { Box, Client } = el
    const s = await read($, pet)
    const b = await read($, bond)

    // 只在输入框正上方活动：app 不直接给输入框宽度，
    // 但输入框在聊天区里居中，右边空白（maxColumns）和左边一样宽，所以 宽度 ≈ 聊天区宽 − 两边空白
    const promptColumns = e.props.floatColumns - 2 * e.props.maxColumns
    const cols = Math.round(Math.max(16, Math.min(200, promptColumns)))
    const rows = Math.round(Math.max(5, Math.min(60, e.props.floatRows)))
    const props = { mood: s.mood, cols, rows, helpers: s.helpers ?? 0, affection: b.affection, stars: b.stars }

    return (
      <Box width={0}>
        <Box position="absolute" anchor="above" right={0}>
          <Client key="pet" module="./pet-client.tsx" props={props} width={cols} height={rows} />
        </Box>
      </Box>
    )
  }).catch(($, e, next) => next(e))
}
