/** Every hole in playing order. Par and name mirror blender/courses.py; `at` is where the island floats. */
export const HOLES: { name: string; par: number; at: [number, number, number] }[] = [
  { name: 'Windmill Meadow', par: 3, at: [0, 0, 0] },
  { name: 'Cascade Gorge', par: 5, at: [84, 6, -30] },
  { name: 'Sunset Point', par: 2, at: [160, 11, 14] },
]
export const PAR = HOLES.reduce((a, h) => a + h.par, 0)
