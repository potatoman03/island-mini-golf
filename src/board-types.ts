/** What /api/leaderboard sends to the game. */
export interface Entry {
  rank: number
  who: string
  name: string
  total: number
  strokes: number[]
  at: number
}
export interface Board {
  holes: number
  players: number
  entries: Entry[]
}
export interface Placed extends Board {
  /** The player's best round, whether others share its place, and whether the round just played matches it. */
  you: { entry: Entry; tied: boolean; best: boolean }
}
