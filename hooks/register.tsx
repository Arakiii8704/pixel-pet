import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Mood, PetState } from '../types'

const OLD_PANE = 'pixel-pet'
const SLEEP_AFTER_MS = 3 * 60 * 1000
const HAMMER_TOOLS = new Set(['Edit', 'Write', 'MultiEdit', 'NotebookEdit'])

const pet = atom({ plugin: 'pixel-pet', key: 'pet' } as const, { mood: 'idle', since: 0, running: 0 } as PetState, {
  shape: 'pet-1',
})
const hidden = atom({ plugin: 'pixel-pet', key: 'hidden' } as const, false)

type Api = EngineInterface

function setMood($: Api, mood: Mood, extra: Partial<PetState> = {}) {
  return update($, pet, s => ({ ...s, ...extra, mood, since: Date.now() }))
}

// happy / sad / pet 过一会儿自动回到待机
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
  await setMood($, s.running > 0 ? 'work' : 'idle')
}

async function maybeSleep($: Api) {
  const s = await read($, pet)
  if (s.mood === 'idle' && Date.now() - s.since > SLEEP_AFTER_MS) await setMood($, 'sleep')
}

async function pat($: Api) {
  await setMood($, 'pet')
  settleLater($, 'pet', 3000)
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({ name: 'pet', description: '让趴在输入框上的 Claude 小人出来或去休息' })
    await update($, pet, (s): PetState => ({ ...s, mood: 'idle', since: Date.now(), running: 0 }))
    // 旧版本开过的单独面板，收掉
    void $.ui.close({ id: OLD_PANE }).catch(() => undefined)

    // 闲置久了就睡觉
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
    if (!e.agentId) await setMood($, 'think', { running: 0, tool: undefined })
    return next(e)
  })

  on('tool.call', async ($, e, next) => {
    await update($, pet, (s): PetState => ({
      ...s,
      mood: HAMMER_TOOLS.has(e.tool) ? 'hammer' : 'work',
      tool: e.tool,
      running: s.running + 1,
      since: Date.now(),
    }))
    const ran = await next(e)
    const isFailed = ran.deny === undefined && ran.isError === true
    const s = await update($, pet, s => ({ ...s, running: Math.max(0, s.running - 1) }))
    if (isFailed) {
      await setMood($, 'sad', { tool: e.tool })
      settleLater($, 'sad', 6000)
    } else if (s.running === 0 && (s.mood === 'work' || s.mood === 'hammer')) {
      await setMood($, 'think')
    }
    return ran
  }).catch(($, e, next) => next(e)) // 小人出问题也不挡工具

  on('turn.complete', async ($, e, next) => {
    const done = await next(e)
    if (!e.agentId) {
      if (e.reason === 'error' || e.reason === 'refusal') {
        await setMood($, 'sad', { running: 0 })
        settleLater($, 'sad', 8000)
      } else if (e.isAborted) {
        await setMood($, 'idle', { running: 0 })
      } else {
        await setMood($, 'happy', { running: 0 })
        settleLater($, 'happy', 5000)
      }
    }
    return done
  })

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

  // 点小人 = 摸摸头
  on('ui.message', async ($, e, next) => {
    const data = e.data as { type?: unknown } | null
    if (e.element === 'pet' && data?.type === 'pat') await pat($)
    return next(e)
  })

  // 趴在原生输入框的上沿：右侧一个不占位的格子，里面的小人浮在输入框上方
  on('ui.render', { component: 'BesidePrompt' }, async ($, e, next) => {
    if (await read($, hidden)) return next(e)
    const el = $.ui.resolve(e)
    if (!('Client' in el)) return next(e)
    const { Box, Client } = el
    const s = await read($, pet)

    // 一块透明的“舞台”浮在输入框上方，小人平时趴在它右下角（输入框上沿），可以在里面被拖着走
    const cols = Math.round(Math.max(16, Math.min(200, e.props.floatColumns - 4)))
    const rows = Math.round(Math.max(5, Math.min(60, e.props.floatRows)))

    return (
      <Box width={0}>
        <Box position="absolute" anchor="above" right={0}>
          <Client key="pet" module="./pet-client.tsx" props={{ mood: s.mood, cols, rows }} width={cols} height={rows} />
        </Box>
      </Box>
    )
  }).catch(($, e, next) => next(e))
}
