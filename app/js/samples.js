// Engine Room - the built-in sample games, used by the Open dialog and tools/build-rom.mjs.
import { sampleProject } from './sample.js';
import { fuseRunnerProject } from './sample-fuse.js';
import { rotorRescueProject } from './sample-heli.js';

export const SAMPLES = [
  { id: 'coin', name: 'Coin Quest', desc: 'Side-scrolling platformer: jump, shoot slimes, collect every coin.', make: sampleProject },
  { id: 'fuse', name: 'Fuse Runner', desc: 'Maze game: drop bombs, blast brick blocks, chain explosions, clear out the critters.', make: fuseRunnerProject },
  { id: 'rotor', name: 'Rotor Rescue', desc: 'Helicopter rescue: land near the camps, fly the prisoners home, dodge flak and drones.', make: rotorRescueProject },
];
export const sampleById = (id) => SAMPLES.find((s) => s.id === id) || SAMPLES[0];
