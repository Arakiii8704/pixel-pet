export type Mood =
  | 'idle' | 'think' | 'work' | 'hammer' | 'happy' | 'sad' | 'sleep' | 'pet' | 'listen'
  | 'search' | 'web' | 'test' | 'testPass' | 'testFail' | 'stamp' | 'ask' | 'trip' | 'party' | 'greet'
export type PetState = {
  mood: Mood
  since: number
  tool?: string
  running: number
  helpers?: number // 正在跑的子任务帮手
  inTurn?: boolean
}
export type Bond = { affection: number; stars: number }

declare module 'claude-code' {
  interface PluginState {
    'pixel-pet': { pet: Shaped<PetState>; hidden: boolean; bond: Bond }
  }
}
