/** The round, in playing order. The leaderboard's server and client both take the hole count and pars from here. */
export const HOLES = [
  { name: 'Windmill Meadow', par: 3 },
  { name: 'Cascade Gorge', par: 5 },
  { name: 'Sunset Point', par: 2 },
]
export const PAR = HOLES.reduce((a, h) => a + h.par, 0)
