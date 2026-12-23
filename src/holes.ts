/** Every hole in playing order. Par and name mirror blender/courses.py; `at` is where the island floats. */
export const HOLES: { name: string; par: number; at: [number, number, number]; file?: number }[] = [
  { name: 'Windmill Meadow', par: 3, at: [0, 0, 0] },
  { name: 'Cascade Gorge', par: 5, at: [84, 6, -30] },
  { name: 'Sunset Point', par: 2, at: [160, 11, 14] },
  { name: 'Geyser Springs', par: 4, at: [166, 14, -100], file: 5 },
  { name: 'Pinball Falls', par: 3, at: [8, 20, -118], file: 7 },
  { name: 'Cloud Castle', par: 5, at: [-74, 27, -56], file: 8 },
]
export const PAR = HOLES.reduce((a, h) => a + h.par, 0)
