/** Every hole in playing order. Par and name mirror blender/courses.py; `at` is where the island floats.
 * `file` is the number in the asset names, when it is not simply the hole's place in this list. */
export const HOLES: { name: string; par: number; at: [number, number, number]; file?: number }[] = [
  { name: 'Windmill Meadow', par: 3, at: [0, 0, 0] },
  { name: 'Cascade Gorge', par: 5, at: [84, 6, -30] },
  { name: 'Sunset Point', par: 2, at: [160, 11, 14] },
  { name: 'Airmail Bay', par: 3, at: [172, 4, 112] },
  { name: 'Runaway Mine', par: 4, at: [16, 8, 104], file: 6 },
]
export const PAR = HOLES.reduce((a, h) => a + h.par, 0)
