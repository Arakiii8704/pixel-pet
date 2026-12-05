export type Mood = 'idle' | 'think' | 'work' | 'hammer' | 'happy' | 'sad' | 'sleep' | 'pet' | 'listen'
export type PetState = { mood: Mood; since: number; tool?: string; running: number }

declare module 'claude-code' {
  interface PluginState {
    'pixel-pet': { pet: Shaped<PetState>; hidden: boolean }
  }
}
