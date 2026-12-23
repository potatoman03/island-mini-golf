/** The soundtrack, written for this game. See score.ts for the notation. */
import type { Track } from './score'

/** The tune the start and end screens share. */
const THEME = `g4 c5 d5 e5:3 g5:2 | e5:3 d5 c5:4 | a4 c5 d5 e5:3 a5:2 | g5:3 f5 d5:4 |
  g5:2 e5 d5 e5:2 b4:2 | c5:3 d5 e5:4 | f5:2 e5 d5 e5:2 d5 b4 | c5:6 -:2`

const start: Track = {
  name: 'Above the Clouds', bpm: 102, beats: 4, swing: 0.54, gain: 0.9, loop: 1,
  alt: { flute: 'vibes', vibes: 'flute' },
  parts: {
    flute: { inst: 'flute', play: 'tune', vol: 0.36, wet: 0.4 },
    pluck: { inst: 'nylon', play: 'tune', vol: 0.42, wet: 0.25, pan: 0.1 },
    vibes: { inst: 'vibes', play: 'tune', vol: 0.55, wet: 0.3, pan: 0.15 },
    under: { inst: 'clarinet', play: 'harmony', vol: 0.2, wet: 0.3, pan: -0.25 },
    bells: { inst: 'bells', play: 'echo', vol: 0.2, wet: 0.5, pan: 0.4, at: 82 },
    keys: { inst: 'keys', play: 'chord', pat: 'x-----o---x-----|x-----o-----o-x-', vol: 0.22, wet: 0.2, at: 62, pan: -0.15 },
    guitar: { inst: 'nylon', play: 'arp', pat: '0-2-1-3-2-1-3-2-', vol: 0.24, wet: 0.25, at: 64, pan: 0.3 },
    pad: { inst: 'pad', play: 'chord', pat: 'x---------------', vol: 0.12, wet: 0.5, at: 60 },
    bass: { inst: 'upright', play: 'bass', pat: '1-----5-1-----5-|1-----5-1---5-a-', vol: 0.46 },
    shaker: { inst: 'shaker', play: 'drum', pat: 'o.o.x.o.o.o.x.oo', vol: 0.16, pan: 0.35 },
    kick: { inst: 'kick', play: 'drum', pat: 'x.....o.x.......', vol: 0.34 },
    rim: { inst: 'rim', play: 'drum', pat: '....x.......x...', fill: '....x.....o.x.oo', vol: 0.16, pan: -0.2, wet: 0.2 },
  },
  sections: {
    A: { chords: 'Cmaj7 | Am7 | Fmaj7 | G | Em7 | Am7 | Dm7,G7 | C6', tune: THEME },
    B: {
      chords: 'Fmaj7 | G | Em7 | Am7 | Fmaj7 | G | C/E | G7sus4,G7',
      tune: 'a5:3 g5 f5:2 c5:2 | b4 c5 d5 g5:3 -:2 | g5:3 e5 b4:4 | c5 b4 c5 e5:5 | a5:3 g5 f5:2 a5:2 | b5:3 a5 g5:2 d5:2 | e5:3 d5 e5:2 g5:2 | d5:6 g4:2',
    },
  },
  form: [
    ['A', 'guitar pad', 0, 2],
    ['A', 'pluck guitar pad bass shaker bells'],
    ['A', 'flute pluck under keys guitar bass shaker kick rim bells'],
    ['B', 'vibes keys guitar pad bass shaker kick rim bells'],
    ['A', 'flute under keys guitar pad bass shaker kick rim bells'],
    ['B', 'vibes guitar pad bells', 0, 4],
    ['B', 'vibes under keys guitar pad bass shaker kick rim', 4, 8],
  ],
}

const windmill: Track = {
  name: 'Buttercup Breeze', bpm: 116, beats: 4, swing: 0.6, gain: 1.15, loop: 1,
  alt: { whistle: 'clarinet', marimba: 'pizz' },
  parts: {
    whistle: { inst: 'whistle', play: 'tune', vol: 0.2, wet: 0.35, pan: -0.1 },
    guitar: { inst: 'nylon', play: 'tune', vol: 0.5, wet: 0.2 },
    marimba: { inst: 'marimba', play: 'tune', vol: 0.5, wet: 0.2, pan: 0.2 },
    under: { inst: 'accordion', play: 'harmony', vol: 0.13, wet: 0.2, pan: -0.3 },
    echo: { inst: 'marimba', play: 'echo', vol: 0.3, wet: 0.3, pan: 0.4, at: 74 },
    uke: { inst: 'uke', play: 'chord', pat: 'x-..x-o-..o-x-o-|x-..x-o-..o-x-oo', vol: 0.21, at: 67, strum: 0.012, pan: -0.25, wet: 0.12 },
    bass: { inst: 'upright', play: 'bass', pat: '1---....5---....|1---....5---..a-', vol: 0.5 },
    shaker: { inst: 'shaker', play: 'drum', pat: 'o.o.x.o.o.o.x.o.', vol: 0.15, pan: 0.35 },
    kick: { inst: 'kick', play: 'drum', pat: 'x.......x.......', vol: 0.36 },
    brush: { inst: 'brush', play: 'drum', pat: '....x.......x...', fill: '....x...o.x.x.x.', vol: 0.2, wet: 0.15 },
    wood: { inst: 'wood', play: 'drum', pat: '................|..........x.x...', vol: 0.12, pan: 0.5, wet: 0.2 },
  },
  sections: {
    A: {
      chords: 'G | C | G | D7 | G | C | D7 | G',
      tune: 'd5 b4 d5 g5:2 e5 d5:2 | e5 c5 e5 g5:2 e5 c5:2 | d5 b4 g4 b4:2 d5 b4:2 | a4:3 b4 a4:2 -:2 | d5 b4 d5 g5:2 a5 b5:2 | a5 g5 e5 g5:2 e5 c5:2 | d5:2 e5 f#5:2 a5 f#5:2 | g5:4 -:4',
    },
    B: {
      chords: 'Em | C | G | D | Em | C | Am7 | D7',
      tune: 'e5:3 f#5 g5:4 | g5:3 a5 g5:2 e5:2 | d5:3 e5 d5:2 b4:2 | a4:6 -:2 | e5:3 f#5 g5:2 b5:2 | c6:3 b5 a5:2 g5:2 | a5:2 g5 e5:2 g5 e5:2 | f#5:2 d5:2 a5:2 f#5:2',
    },
    C: {
      chords: 'C | G | C | G | C | G/B | Am7 | D7',
      tune: '-:2 g4 c5 e5:2 c5:2 | -:2 g4 b4 d5:2 b4:2 | -:2 c5 e5 g5:2 e5:2 | d5 e5 d5 b4:5 | -:2 g4 c5 e5:2 g5:2 | -:2 b4 d5 g5:2 d5:2 | c5 d5 e5 g5:3 e5:2 | d5:2 - d5 f#5:2 a5:2',
    },
  },
  form: [
    ['A', 'uke shaker', 0, 2],
    ['A', 'guitar uke bass shaker echo'],
    ['A', 'guitar whistle under uke bass shaker kick brush wood echo'],
    ['B', 'guitar whistle under uke bass shaker kick brush'],
    ['A', 'whistle marimba uke bass shaker kick brush wood'],
    ['C', 'marimba uke bass wood shaker'],
    ['B', 'marimba under uke bass kick shaker brush'],
  ],
}

const gorge: Track = {
  name: 'River Steps', bpm: 108, beats: 4, gain: 0.95, loop: 1,
  alt: { flute: 'clarinet', harp: 'nylon' },
  parts: {
    flute: { inst: 'flute', play: 'tune', vol: 0.34, wet: 0.5 },
    harp: { inst: 'harp', play: 'tune', vol: 0.42, wet: 0.4, pan: 0.15 },
    under: { inst: 'strings', play: 'harmony', vol: 0.2, wet: 0.4, pan: -0.2 },
    stream: { inst: 'marimba', play: 'arp', pat: '0.2.1.3.2.1.3.2.|0.2.1.3.4.3.2.1.', vol: 0.26, wet: 0.25, at: 64, pan: -0.35 },
    drops: { inst: 'celesta', play: 'echo', vol: 0.2, wet: 0.5, pan: 0.45, at: 81 },
    strings: { inst: 'strings', play: 'chord', pat: 'x---------------', vol: 0.15, wet: 0.4, at: 59 },
    bass: { inst: 'upright', play: 'bass', pat: '1--.1---5---1-..|1--.1---5---8-a-', vol: 0.48 },
    low: { inst: 'congaL', play: 'drum', pat: 'x.....x...x.....', fill: 'x.....x...x.x.xx', vol: 0.26, pan: -0.15, wet: 0.2 },
    high: { inst: 'congaH', play: 'drum', pat: '..o.x..o....x.oo', vol: 0.2, pan: 0.2, wet: 0.2 },
    shaker: { inst: 'shaker', play: 'drum', pat: 'xoooxoooxoooxooo', vol: 0.1, pan: 0.4 },
    kick: { inst: 'kick', play: 'drum', pat: 'x.......x.o.....', vol: 0.32 },
  },
  sections: {
    A: {
      chords: 'Am | Am7 | F | G | Am | C | F | Em7',
      tune: 'a4:3 e5:3 d5 c5 | d5:2 c5 a4:5 | a4:3 f5:3 e5 d5 | e5:2 d5 b4:5 | c5:3 e5:3 g5 e5 | g5:3 e5 d5:2 c5:2 | a5:3 g5 f5:2 c5:2 | e5:3 d5 b4:4',
    },
    B: {
      chords: 'F | G | Am | Em | F | G | C | E7',
      tune: 'c5 f5 a5:4 g5 f5 | g5:3 d5 b4:4 | c5 e5 a5:4 b5 a5 | g5:3 e5 b4:4 | a5:2 a5 g5 f5:2 c5:2 | b5:2 b5 a5 g5:2 d5:2 | c6:3 b5 g5:2 e5:2 | e5:3 g#5:3 b5:2',
    },
    C: {
      chords: 'Am | G | F | Em | F | C/E | Dm7 | E7',
      tune: 'e5:6 d5:2 | d5:6 b4:2 | c5:6 a4:2 | b4:8 | a4:2 c5:2 e5:4 | g5:4 e5:4 | f5:3 e5 c5:4 | e5:4 g#5:4',
    },
  },
  form: [
    ['A', 'stream shaker', 0, 2],
    ['A', 'harp stream bass low shaker drops'],
    ['A', 'harp flute under stream strings bass low high shaker kick'],
    ['B', 'flute under stream strings bass low high shaker kick'],
    ['C', 'harp strings drops bass'],
    ['A', 'harp stream bass low high shaker drops kick'],
    ['B', 'flute harp under stream strings bass low high shaker kick'],
  ],
}

const sunset: Track = {
  name: 'Slow Snail Bossa', bpm: 100, beats: 4, gain: 0.95, loop: 1,
  alt: { vibes: 'flute', flute: 'vibes' },
  parts: {
    vibes: { inst: 'vibes', play: 'tune', vol: 0.55, wet: 0.3, pan: 0.12 },
    flute: { inst: 'flute', play: 'tune', vol: 0.3, wet: 0.4 },
    lead: { inst: 'nylon', play: 'tune', vol: 0.42, wet: 0.22, pan: 0.05 },
    under: { inst: 'keys', play: 'harmony', vol: 0.22, wet: 0.3, pan: -0.3 },
    guitar: { inst: 'nylon', play: 'chord', pat: 'x--.o--.o-.x--..|..x--.o--.x-.o-.', vol: 0.21, at: 62, strum: 0.004, pan: -0.25, wet: 0.18 },
    keys: { inst: 'keys', play: 'chord', pat: 'x-----------....|..o---------....', vol: 0.16, at: 65, pan: 0.3, wet: 0.3 },
    glint: { inst: 'celesta', play: 'echo', vol: 0.17, wet: 0.5, pan: 0.4, at: 79 },
    bass: { inst: 'upright', play: 'bass', pat: '1-----5-5-----1-|1-----5-5-----a-', vol: 0.5 },
    shaker: { inst: 'shaker', play: 'drum', pat: 'xoooxoooxoooxooo', vol: 0.11, pan: 0.35 },
    rim: { inst: 'rim', play: 'drum', pat: 'x..x..x...x..x..|..x..x..x..x..x.', vol: 0.12, pan: -0.35, wet: 0.25 },
    kick: { inst: 'kick', play: 'drum', pat: 'x.....ox......ox', vol: 0.26 },
  },
  sections: {
    A: {
      chords: 'Fmaj7 | Fmaj7 | Gm7 | C7 | Am7 | D7 | Gm7 | C7',
      tune: '- a4 c5 e5:3 d5 c5 | a4:3 g4 a4:4 | - bb4 d5 f5:3 d5 bb4 | e5:3 d5 c5:4 | - c5 e5 g5:3 e5 c5 | f#5:3 e5 d5:4 | f5:2 d5 bb4:2 a4 g4:2 | bb4:3 a4 g4:4',
    },
    B: {
      chords: 'Bbmaj7 | Bbm6 | Fmaj7 | D7 | Gm7 | C7 | Fmaj7 | Gm7,C7',
      tune: 'd5:3 f5 a5:4 | g5:3 f5 db5:4 | c5:3 e5 a5:4 | f#5:3 e5 d5:2 c5:2 | bb4 d5 f5 a5:3 g5 f5 | e5:3 g5 bb5:2 g5:2 | a5:5 g5 e5 c5 | d5:3 c5 bb4:2 g4:2',
    },
  },
  form: [
    ['A', 'guitar shaker', 0, 2],
    ['A', 'vibes guitar bass shaker rim'],
    ['A', 'vibes under guitar keys bass shaker rim kick glint'],
    ['B', 'lead flute guitar keys bass shaker rim kick'],
    ['A', 'lead flute under guitar keys bass shaker rim kick glint'],
    ['B', 'vibes under guitar keys bass shaker kick rim glint'],
  ],
}

const airmail: Track = {
  name: 'Special Delivery', bpm: 134, beats: 4, swing: 0.64, gain: 1.03, loop: 1,
  alt: { accordion: 'clarinet', brass: 'accordion' },
  parts: {
    accordion: { inst: 'accordion', play: 'tune', vol: 0.22, wet: 0.25, pan: -0.1 },
    pluck: { inst: 'nylon', play: 'tune', vol: 0.46, wet: 0.18 },
    brass: { inst: 'brass', play: 'tune', vol: 0.24, wet: 0.35, pan: 0.15 },
    under: { inst: 'brass', play: 'harmony', vol: 0.17, wet: 0.3, pan: -0.25 },
    reply: { inst: 'whistle', play: 'echo', vol: 0.15, wet: 0.35, pan: 0.4, at: 82 },
    uke: { inst: 'uke', play: 'chord', pat: '....x-......x-..|....x-..o-..x-o-', vol: 0.27, at: 65, strum: 0.008, pan: -0.3, wet: 0.12 },
    bass: { inst: 'upright', play: 'bass', pat: '1---....5---....|1---3---5---a---', vol: 0.52 },
    snare: { inst: 'brush', play: 'drum', pat: 'o..ox..oo..ox..o|o..ox..oo.oox.oo', fill: 'x.oox.oox.x.xxxx', vol: 0.19, pan: 0.1, wet: 0.15 },
    kick: { inst: 'kick', play: 'drum', pat: 'x.......x.......', vol: 0.36 },
    hat: { inst: 'hat', play: 'drum', pat: '....x.......x...', vol: 0.12, pan: 0.3 },
    tamb: { inst: 'tamb', play: 'drum', pat: 'o.o.x.o.o.o.x.o.', vol: 0.11, pan: 0.4 },
  },
  sections: {
    A: {
      chords: 'Bb6 | G7 | Cm7 | F7 | Bb6 | G7 | Cm7,F7 | Bb6',
      tune: 'f4:2 bb4 d5:3 c5 bb4 | b4:3 d5 g5:4 | g5:2 eb5 c5:3 d5 eb5 | f5:3 eb5 c5:4 | f5:2 d5 bb4:3 d5 f5 | g5:3 f5 d5:2 b4:2 | c5 d5 eb5 g5 f5:2 a4:2 | bb4:4 -:4',
    },
    B: {
      chords: 'Eb | Edim7 | Bb/F | G7 | C7 | C7 | F7 | F7',
      tune: 'g5:3 g5 bb5:2 g5:2 | g5:3 e5 bb4:4 | f5:3 f5 bb5:2 f5:2 | d5:3 f5 b4:4 | e5:2 g5 e5:2 c5 e5:2 | g5:3 a5 bb5:2 g5:2 | a5:4 f5:4 | c5 d5 eb5 f5 g5 a5 -:2',
    },
  },
  form: [
    ['B', 'bass snare uke', 6, 8],
    ['A', 'pluck accordion uke bass snare kick reply'],
    ['A', 'accordion pluck under uke bass snare kick hat tamb reply'],
    ['B', 'pluck brass uke bass snare kick hat tamb'],
    ['A', 'accordion brass under uke bass snare kick hat tamb'],
    ['A', 'reply uke bass snare', 0, 4],
    ['A', 'pluck accordion uke bass snare kick reply', 4, 8],
    ['B', 'pluck brass under uke bass snare kick hat tamb'],
  ],
}

const geyser: Track = {
  name: 'Bubble Pot', bpm: 106, beats: 4, swing: 0.6, gain: 1.2, loop: 1,
  alt: { clarinet: 'whistle', pizz: 'marimba' },
  parts: {
    clarinet: { inst: 'clarinet', play: 'tune', vol: 0.22, wet: 0.3 },
    pizz: { inst: 'pizz', play: 'tune', vol: 0.42, wet: 0.25, pan: 0.2 },
    under: { inst: 'clarinet', play: 'harmony', vol: 0.15, wet: 0.3, pan: -0.25, oct: 0 },
    bubbles: { inst: 'marimba', play: 'echo', vol: 0.3, wet: 0.35, pan: 0.45, at: 78 },
    plip: { inst: 'pizz', play: 'chord', pat: '..x...x...x...x.|..x...x...x.o.x.', vol: 0.17, at: 63, pan: -0.3, wet: 0.2 },
    roll: { inst: 'marimba', play: 'arp', pat: '0.1.2.1.0.1.3.2.', vol: 0.22, at: 60, pan: 0.3, wet: 0.2 },
    bass: { inst: 'upright', play: 'bass', pat: '1--.....5--.....|1--...1-5--...a-', vol: 0.55 },
    kick: { inst: 'kick', play: 'drum', pat: 'x.......x..o....', vol: 0.34 },
    rim: { inst: 'rim', play: 'drum', pat: '....x.......x...', vol: 0.14, wet: 0.2 },
    wood: { inst: 'wood', play: 'drum', pat: 'x..x..x.........|........x.x.x...', fill: 'x..x..x.x.x.xxxx', vol: 0.13, pan: 0.35, wet: 0.25 },
    shaker: { inst: 'shaker', play: 'drum', pat: '..x...x...x...x.', vol: 0.14, pan: -0.4 },
  },
  sections: {
    A: {
      chords: 'D | D | C | G | D | D7 | C,G | D',
      tune: 'd5 - a4 d5 f#5 - d5 - | e5 f#5 g5 f#5 d5:2 a4:2 | e5 - c5 e5 g5 - e5 - | d5 e5 d5 b4:3 -:2 | d5 - a4 d5 f#5 - a5 - | b5 a5 f#5 a5:3 f#5:2 | g5 e5 c5 e5 d5 b4 g4 b4 | d5:3 - d6 -:3',
    },
    B: {
      chords: 'G | D/F# | Em7 | A7 | G | D/F# | Em7 | A7',
      tune: 'b4:3 d5 g5:4 | f#5:3 e5 d5:2 a4:2 | g5:3 f#5 e5:2 b4:2 | c#5 e5 g5 e5:3 -:2 | b5:3 a5 g5:2 d5:2 | a5:3 f#5 d5:4 | g5 - e5 g5 b5 - g5 - | a5:2 g5 e5 c#5 e5 -:2',
    },
  },
  form: [
    ['A', 'roll wood', 0, 2],
    ['A', 'pizz plip bass wood shaker bubbles'],
    ['A', 'clarinet pizz plip bass kick rim wood shaker bubbles'],
    ['B', 'clarinet pizz under roll plip bass kick rim shaker bubbles'],
    ['A', 'clarinet pizz roll plip bass kick rim wood shaker'],
    ['A', 'roll bass wood bubbles', 0, 4],
    ['A', 'pizz roll bass wood kick shaker', 4, 8],
    ['B', 'clarinet pizz under roll plip bass kick rim shaker wood'],
  ],
}

const mine: Track = {
  name: 'Rattletrap Rails', bpm: 146, beats: 4, swing: 0.53, gain: 1.15, loop: 1,
  alt: { harmonica: 'whistle' },
  parts: {
    harmonica: { inst: 'harmonica', play: 'tune', vol: 0.2, wet: 0.28 },
    pick: { inst: 'nylon', play: 'tune', vol: 0.38, wet: 0.18, pan: 0.2 },
    under: { inst: 'harmonica', play: 'harmony', vol: 0.14, wet: 0.25, pan: -0.25 },
    banjo: { inst: 'banjo', play: 'arp', pat: '0.2.3.1.2.3.1.2.|0.2.3.1.4.3.2.1.', vol: 0.21, wet: 0.12, at: 66, pan: -0.35 },
    chop: { inst: 'uke', play: 'chord', pat: '....x.......x...', vol: 0.24, at: 63, strum: 0.006, pan: 0.35, wet: 0.1 },
    bass: { inst: 'upright', play: 'bass', pat: '1---....5---....|1---....5---a---', vol: 0.54 },
    train: { inst: 'brush', play: 'drum', pat: 'ooxoooxoooxoooxo', fill: 'ooxoooxoxoxoxxxx', vol: 0.12, pan: 0.1, wet: 0.1 },
    kick: { inst: 'kick', play: 'drum', pat: 'x.......x.......', vol: 0.38 },
    clank: { inst: 'wood', play: 'drum', pat: '............x.o.|................', vol: 0.12, pan: 0.5, wet: 0.3 },
    clap: { inst: 'clap', play: 'drum', pat: '....x.......x...', vol: 0.13, wet: 0.2 },
  },
  sections: {
    A: {
      chords: 'Em | Em | D | D | Em | G | Am,B7 | Em',
      tune: 'e5:2 e5 g5 e5 d5 b4:2 | d5 e5 d5 b4 a4 g4 e4:2 | f#4 a4 d5:2 d5 e5 f#5:2 | e5 d5 a4 d5:3 -:2 | e5:2 e5 g5 a5 g5 e5:2 | g5 a5 b5 a5 g5 e5 d5:2 | c5 e5 a5:2 f#5 d#5 b4:2 | e5:5 -:3',
    },
    B: {
      chords: 'C | G | D | Em | C | G | B7 | B7',
      tune: 'g5:3 e5 c5:2 e5:2 | d5:3 e5 d5:2 b4:2 | a5:3 f#5 d5:2 f#5:2 | g5:3 f#5 e5:4 | g5 g5 g5 e5 g5:2 c6:2 | b5:3 a5 g5:4 | a5:2 f#5:2 d#5:2 f#5:2 | b5:6 -:2',
    },
  },
  form: [
    ['A', 'banjo train', 0, 2],
    ['A', 'pick banjo bass train kick'],
    ['A', 'harmonica pick banjo chop bass train kick clank'],
    ['B', 'harmonica pick under banjo chop bass train kick clap'],
    ['A', 'harmonica pick banjo chop bass train kick clank clap'],
    ['A', 'banjo bass clank train'],
    ['B', 'pick under banjo chop bass train kick'],
    ['A', 'harmonica pick under banjo chop bass train kick clap clank'],
  ],
}

const pinball: Track = {
  name: 'Silver Ball Boogie', bpm: 120, beats: 4, transpose: 3, gain: 0.85, loop: 1,
  alt: { vibes: 'marimba' },
  parts: {
    synth: { inst: 'synth', play: 'tune', vol: 0.18, wet: 0.32, oct: -1 },
    vibes: { inst: 'vibes', play: 'tune', vol: 0.46, wet: 0.3, pan: 0.15 },
    under: { inst: 'synth', play: 'harmony', vol: 0.13, wet: 0.3, pan: -0.3 },
    dings: { inst: 'bells', play: 'echo', vol: 0.2, wet: 0.45, pan: 0.45, at: 84 },
    keys: { inst: 'keys', play: 'chord', pat: 'x-.x-.x---.o-.x-|x-.x-.x---.x-.o-', vol: 0.18, at: 63, pan: -0.2, wet: 0.2 },
    pluck: { inst: 'pizz', play: 'arp', pat: '..2.3.2...2.4.3.', vol: 0.2, at: 67, pan: 0.35, wet: 0.25 },
    pad: { inst: 'strings', play: 'chord', pat: 'x---------------', vol: 0.12, at: 67, wet: 0.4 },
    bass: { inst: 'slap', play: 'bass', pat: '1-.18-.1..1-8-a-|1-.18-.1..5-8-a-', vol: 0.42 },
    kick: { inst: 'kick', play: 'drum', pat: 'x...x...x...x...', vol: 0.42 },
    clap: { inst: 'clap', play: 'drum', pat: '....x.......x...', fill: '....x.......x.xx', vol: 0.2, wet: 0.2 },
    hat: { inst: 'hat', play: 'drum', pat: 'o.ooo.ooo.ooo.oo', vol: 0.12, pan: 0.2 },
    open: { inst: 'open', play: 'drum', pat: '..x...x...x...x.', vol: 0.1, pan: 0.2 },
  },
  sections: {
    A: {
      chords: 'Fmaj7 | G | Em7 | Am7 | Fmaj7 | G | Cmaj7 | C7',
      tune: '- e5 - e5 d5 c5 a4:2 | - d5 - d5 c5 b4 g4:2 | - b4 d5 e5:2 g5 e5:2 | d5 c5 a4 c5:3 -:2 | - e5 - e5 d5 c5 a5:2 | g5 - d5 g5:3 b5:2 | b5:2 g5 e5:2 d5 c5 e5 | g5:3 bb5 g5:2 e5:2',
    },
    B: {
      chords: 'Dm7 | G7 | Cmaj7 | Am7 | Dm7 | G7 | E7 | E7',
      tune: 'f5:3 a5 c6:2 a5:2 | b5:3 g5 f5:2 d5:2 | e5:3 g5 b5:2 g5:2 | a5:3 e5 c5:4 | d5 f5 a5 c6:3 a5:2 | b5 a5 g5 d5:3 f5:2 | e5:3 g#5 b5:2 d6:2 | - b5 - g#5 - e5 -:2',
    },
  },
  form: [
    ['A', 'pluck hat kick', 0, 2],
    ['A', 'vibes synth keys bass kick hat dings'],
    ['A', 'vibes synth under keys pluck bass kick clap hat open dings'],
    ['B', 'vibes keys pad pluck bass kick clap hat open'],
    ['A', 'vibes synth under keys pad pluck bass kick clap hat open dings'],
    ['A', 'pluck bass dings clap', 0, 4],
    ['A', 'vibes keys pluck bass kick hat clap', 4, 8],
    ['B', 'vibes synth under keys pad bass kick clap hat open'],
  ],
}

const castle: Track = {
  name: 'The Cloud Queen’s Waltz', bpm: 144, beats: 3, gain: 0.9, loop: 1,
  alt: { celesta: 'harp', flute: 'clarinet' },
  parts: {
    celesta: { inst: 'celesta', play: 'tune', vol: 0.46, wet: 0.4, pan: 0.15 },
    flute: { inst: 'flute', play: 'tune', vol: 0.28, wet: 0.45 },
    violins: { inst: 'strings', play: 'tune', vol: 0.3, wet: 0.45, pan: -0.15 },
    under: { inst: 'strings', play: 'harmony', vol: 0.18, wet: 0.4, pan: 0.25 },
    harp: { inst: 'harp', play: 'arp', pat: '0-1-2-3-4-3-|0-1-2-3-2-1-', vol: 0.26, wet: 0.35, at: 60, pan: 0.35 },
    pum: { inst: 'pizz', play: 'chord', pat: '....x...x...', vol: 0.19, at: 63, pan: -0.25, wet: 0.25 },
    choir: { inst: 'choir', play: 'chord', pat: 'x-----------', vol: 0.15, at: 65, wet: 0.55 },
    stars: { inst: 'bells', play: 'echo', vol: 0.17, wet: 0.55, pan: 0.45, at: 86 },
    bass: { inst: 'upright', play: 'bass', pat: '1-------....|5-------..a-', vol: 0.48 },
    timp: { inst: 'timp', play: 'bass', pat: '1...........|............', vol: 0.3, wet: 0.35 },
    tri: { inst: 'ride', play: 'drum', pat: '....o...o...', vol: 0.09, pan: 0.3 },
    snare: { inst: 'brush', play: 'drum', pat: '....o...o.o.', fill: 'x.o.x.o.xxxx', vol: 0.13, wet: 0.2 },
  },
  sections: {
    A: {
      chords: 'D | D | G | A | Bm | Bm | G | A | D | F#m | G | D/F# | Em7 | A7 | D | D',
      tune: 'a4:2 d5:2 f#5:2 | a5:4 f#5:2 | g5:4 d5:2 | e5:6 | b4:2 d5:2 f#5:2 | b5:4 f#5:2 | g5:4 b5:2 | a5:6 | d6:4 a5:2 | c#6:4 a5:2 | b5:4 g5:2 | a5:3 g5 f#5:2 | g5:3 f#5 e5:2 | c#5:2 e5:2 g5:2 | d5:6 | -:6',
    },
    B: {
      chords: 'Bb | C | D | D | Bb | C | A | A | G | A | F#m | Bm | Em7 | A7 | D | A7',
      tune: 'd5:2 f5:2 bb5:2 | c6:3 bb5 g5:2 | a5:6 | f#5:4 d5:2 | d5:2 f5:2 bb5:2 | c6:3 d6 c6:2 | c#6:6 | e5:2 a5:2 c#6:2 | b5:4 d6:2 | c#6:4 a5:2 | a5:4 f#5:2 | d5:2 f#5:2 b5:2 | g5:3 f#5 e5:2 | a5:4 g5:2 | f#5:6 | e5:6',
    },
  },
  form: [
    ['A', 'harp', 0, 4],
    ['A', 'celesta harp bass stars'],
    ['A', 'violins celesta under harp pum bass timp tri snare stars'],
    ['B', 'violins under harp choir pum bass timp snare'],
    ['A', 'celesta flute pum choir bass tri stars'],
    ['B', 'celesta violins under harp choir pum bass timp tri snare'],
  ],
}

const end: Track = {
  name: 'Golden Hour Home', bpm: 86, beats: 4, transpose: 5, swing: 0.54, gain: 0.93, loop: 1,
  alt: { nylon: 'keys', flute: 'clarinet' },
  parts: {
    guitar: { inst: 'nylon', play: 'tune', vol: 0.52, wet: 0.3, oct: -1 },
    flute: { inst: 'flute', play: 'tune', vol: 0.26, wet: 0.45, oct: -1 },
    vibes: { inst: 'vibes', play: 'tune', vol: 0.42, wet: 0.35, pan: 0.15 },
    under: { inst: 'strings', play: 'harmony', vol: 0.2, wet: 0.4, pan: -0.2 },
    harp: { inst: 'harp', play: 'arp', pat: '0-1-2-3-4-3-2-1-', vol: 0.25, wet: 0.35, at: 60, pan: 0.3 },
    strings: { inst: 'strings', play: 'chord', pat: 'x---------------', vol: 0.15, wet: 0.45, at: 60 },
    keys: { inst: 'keys', play: 'chord', pat: 'x-----o-----x---', vol: 0.18, at: 62, pan: -0.2, wet: 0.25 },
    stars: { inst: 'bells', play: 'echo', vol: 0.18, wet: 0.55, pan: 0.4, at: 82 },
    bass: { inst: 'upright', play: 'bass', pat: '1-------5-----1-|1-------5-----a-', vol: 0.48 },
    brush: { inst: 'brush', play: 'drum', pat: '..o.x..o..o.x.o.', vol: 0.12, wet: 0.2, pan: 0.15 },
    kick: { inst: 'kick', play: 'drum', pat: 'x.......x.o.....', vol: 0.26 },
  },
  sections: {
    A: { chords: 'Cmaj7 | Am7 | Fmaj7 | G | Em7 | Am7 | Dm7,G7 | C6', tune: THEME },
    B: {
      chords: 'F | Fm6 | Em7 | A7 | Dm7 | G7 | C | C7',
      tune: 'a4:3 g4 e4:2 c5:2 | ab4:3 c5 d5:4 | g4:3 b4 e5:4 | c#5:2 e5:2 g5:4 | f5:3 e5 d5:2 a4:2 | b4:2 d5:2 f5:2 g5:2 | e5:8 | c5:4 bb4:4',
    },
  },
  form: [
    ['A', 'harp', 0, 2],
    ['A', 'guitar harp strings bass stars'],
    ['A', 'vibes under keys harp strings bass brush kick stars'],
    ['B', 'flute guitar keys strings bass brush kick'],
    ['A', 'guitar flute under keys harp strings bass brush kick stars'],
    ['B', 'vibes under harp strings bass brush kick stars'],
  ],
}

export const TRACKS = { start, windmill, gorge, sunset, airmail, geyser, mine, pinball, castle, end } satisfies Record<string, Track>
export type TrackId = keyof typeof TRACKS
/** Each island's own tune, hole 1 first. */
export const ISLAND_TUNES: TrackId[] = ['windmill', 'gorge', 'sunset', 'airmail', 'geyser', 'mine', 'pinball', 'castle']
