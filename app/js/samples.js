// PCE Maker - the built-in sample games, used by the Open dialog and tools/build-rom.mjs.
import { sampleProject } from './sample.js';
import { fuseRunnerProject } from './sample-fuse.js';

export const SAMPLES = [
  { id: 'coin', name: 'Coin Quest', desc: 'Side-scrolling platformer: jump, shoot slimes, collect every coin.', make: sampleProject },
  { id: 'fuse', name: 'Fuse Runner', desc: 'Maze game: drop bombs, blast brick blocks, chain explosions, clear out the critters.', make: fuseRunnerProject },
];
export const sampleById = (id) => SAMPLES.find((s) => s.id === id) || SAMPLES[0];
