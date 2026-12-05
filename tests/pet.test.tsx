import { expect, test } from 'claude-code/testing'

// floatColumns 120、两边空白各 20 → 舞台 80 列（输入框宽）；floatRows 12 → 12 行。小人身体在家时大约占第 66–74 列、第 10–12 行。
const BESIDE = {
  plugin: 'pixel-pet',
  component: 'BesidePrompt',
  props: { maxColumns: 20, floatRows: 12, floatColumns: 120, isWorking: false, view: {} },
} as const
const ON_PET = { x: 70, y: 10 }

test('the pet clicks, gets dizzy, drags and springs back home', async ($, on) => {
  on('command.register', () => ({ value: { command: 'pet' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  const afters: number[] = []
  on('clock.every', () => ({ value: {} }) as never)
  const store = new Map<string, unknown>()
  on('store.get', (_, e: any) => ({ value: store.get(e.key) }) as never)
  on('store.set', (_, e: any) => {
    store.set(e.key, e.value)
    return { value: undefined } as never
  })
  on('clock.after', (_, e: any) => {
    afters.push(e.ms)
    return { value: {} } as never
  })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })

  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = (await $.ui.mount({ ...BESIDE, surface } as never)) as any
    expect(await ui.find({ type: 'Box' })).toBeTruthy()
    // 一次点击算不算“摸头”：看它有没有排上 3 秒后恢复的定时
    const click = async (at = ON_PET) => {
      const before = afters.length
      await ui.pointer({ type: 'down', ...at, button: 'left' })
      await ui.pointer({ type: 'up', ...at, button: 'left' })
      await ui.advance(120) // 小人每帧最多发一条消息，等它送到
      return afters.slice(before).includes(3000)
    }

    // 点一下 = 摸摸头
    expect(await click()).toBe(true)

    // 点空白处不算
    expect(await click({ x: 5, y: 2 })).toBe(false)

    // 连点 4 下：前 3 下摸头，第 4 下转晕
    await ui.advance(2000)
    const four = [await click(), await click(), await click(), await click()]
    expect(four).toEqual([true, true, true, false])
    await ui.advance(4000)

    // 拖走：不算摸头
    await ui.pointer({ type: 'down', ...ON_PET, button: 'left' })
    for (const [x, y] of [[65, 9], [55, 7], [40, 4], [60, 3], [30, 3], [62, 4], [25, 3]]) {
      await ui.pointer({ type: 'move', x, y, button: 'left' })
      await ui.advance(33) // 真实拖动时两次 move 之间有时间，小人会追过去
    }
    const n = afters.length
    await ui.pointer({ type: 'up', x: 25, y: 3, button: 'left' })
    expect(afters.slice(n).includes(3000)).toBe(false)
    // 刚放手时它还在半空，家那里点不到它
    expect(await click()).toBe(false)

    // 放手后自己弹回家：过一会儿在家的位置点它，又能摸头
    await ui.advance(4000)
    expect(await click()).toBe(true)

    // 用力往右上甩：撞墙、掉下来、自己跑回家
    await ui.pointer({ type: 'down', ...ON_PET, button: 'left' })
    for (const [x, y] of [[60, 9], [50, 6], [40, 3], [70, 2], [79, 1]]) {
      await ui.pointer({ type: 'move', x, y, button: 'left' })
      await ui.advance(33) // 真实拖动时两次 move 之间有时间，小人会追过去
    }
    await ui.pointer({ type: 'up', x: 79, y: 1, button: 'left' })
    await ui.advance(6000)
    expect(await click()).toBe(true)

    // 轻轻拖一点点再放：吸回去
    await ui.advance(2000)
    await ui.pointer({ type: 'down', ...ON_PET, button: 'left' })
    for (const [x, y] of [[69, 10], [68, 9], [67, 9]]) {
      await ui.pointer({ type: 'move', x, y, button: 'left' })
      await ui.advance(33) // 真实拖动时两次 move 之间有时间，小人会追过去
    }
    await ui.pointer({ type: 'up', x: 67, y: 9, button: 'left' })
    await ui.advance(3000)
    expect(await click()).toBe(true)

    // 松手那一下丢了：之后的 move 不带按钮，小人要自己放下，不能粘在鼠标上
    await ui.pointer({ type: 'down', ...ON_PET, button: 'left' })
    for (const [x, y] of [[66, 9], [60, 8]]) {
      await ui.pointer({ type: 'move', x, y, button: 'left' })
      await ui.advance(33)
    }
    await ui.pointer({ type: 'move', x: 50, y: 6 })
    await ui.pointer({ type: 'move', x: 20, y: 2 })
    await ui.advance(5000)
    expect(await click()).toBe(true)

    // 点空白处的地面（可能有星星）不会出错
    await ui.pointer({ type: 'down', x: 20, y: 11, button: 'left' })
    await ui.pointer({ type: 'up', x: 20, y: 11, button: 'left' })

    // 悬停很久（心心眼），然后让它闲着跑完一整轮小动作（散步、跳舞、喷嚏、缩头……），都不能画崩
    await ui.pointer({ type: 'enter', ...ON_PET })
    await ui.advance(5000)
    await ui.pointer({ type: 'leave', x: 0, y: 0 })
    await ui.advance(70 * 110 * 13)
    expect(await ui.find({ type: 'Box' })).toBeTruthy()
    await ui.unmount()
  }
})
