/** Every hole in playing order, matching the numbers in the asset names. Par and name mirror blender/courses.py; `at` is where the island floats. */
export const HOLES: { name: string; par: number; at: [number, number, number] }[] = [
  { name: 'Windmill Meadow', par: 3, at: [0, 0, 0] },
  { name: 'Cascade Gorge', par: 5, at: [84, 6, -30] },
  { name: 'Sunset Point', par: 2, at: [160, 11, 14] },
  { name: 'Airmail Bay', par: 3, at: [172, 4, 112] },
  { name: 'Geyser Springs', par: 4, at: [84, 10, 132] },
  { name: 'Runaway Mine', par: 4, at: [-4, 8, 112] },
  { name: 'Pinball Falls', par: 3, at: [-84, 18, 60] },
  { name: 'Cloud Castle', par: 5, at: [-92, 27, -34] },
]
export const PAR = HOLES.reduce((a, h) => a + h.par, 0)
