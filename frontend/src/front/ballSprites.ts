import { outline } from '../shape/geometry';
import { ODD } from './presetShapes';

type Rgb = readonly [number, number, number];

const INK: Rgb = [18, 23, 26];
const RIGHT: Rgb = [233, 237, 238];
const WRONG: Rgb = [244, 88, 94];

/** One light for the whole section, from the top left and in front. */
export const LIGHT: Rgb = [-0.5, -0.66, 0.56];
export const LEVELS = 14;
export const BENDS = 7;
/** Half a cell in sphere radii: the sphere plus the shade it throws on whatever is behind it. */
export const CELL_REACH = 1.36;

const BENT = (() => {
  const radii = outline(ODD);
  const most = Math.max(...radii);
  return radii.map((r) => (0.3 + 0.7 * (r / most)) * 1.22);
})();

function bentEdge(angle: number): number {
  const at = ((((angle / (2 * Math.PI)) % 1) + 1) % 1) * BENT.length;
  const i = Math.floor(at);
  const ease = (1 - Math.cos((at - i) * Math.PI)) / 2;
  return BENT[i] + (BENT[(i + 1) % BENT.length] - BENT[i]) * ease;
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/**
 * Every look an account can have, lit once: a row for the round shape and one per turn of the bent shape, a column per
 * brightness. Drawing a frame is then only copying cells.
 */
export function bakeAccounts(radius: number) {
  const cell = Math.ceil(radius * CELL_REACH * 2);
  const atlas = document.createElement('canvas');
  atlas.width = cell * LEVELS;
  atlas.height = cell * (BENDS + 1);
  const context = atlas.getContext('2d');
  if (!context) { return { atlas, cell }; }
  const image = context.createImageData(atlas.width, atlas.height);

  for (let row = 0; row <= BENDS; row++) {
    const turn = (row / BENDS) * 2 * Math.PI;
    const edgeAt = row === 0 ? () => 1 : (angle: number) => bentEdge(angle + turn);
    const base = row === 0 ? RIGHT : WRONG;
    const height = (x: number, y: number) => {
      const edge = edgeAt(Math.atan2(y, x));
      return Math.sqrt(Math.max(0, 1 - (x * x + y * y) / (edge * edge)));
    };

    for (let py = 0; py < cell; py++) {
      for (let px = 0; px < cell; px++) {
        const x = (px + 0.5 - cell / 2) / radius;
        const y = (py + 0.5 - cell / 2) / radius;
        const past = Math.hypot(x, y) - edgeAt(Math.atan2(y, x));
        const cover = clamp01(0.5 - past * radius);
        const halo = 0.62 * clamp01(1 - past / 0.34) ** 2;
        const alpha = cover + (1 - cover) * halo;
        if (alpha <= 0) { continue; }

        const step = 0.04;
        const h = height(x, y);
        const nx = (height(x - step, y) - height(x + step, y)) / (2 * step);
        const ny = (height(x, y - step) - height(x, y + step)) / (2 * step);
        const size = Math.hypot(nx, ny, 1);
        const facing = (nx * LIGHT[0] + ny * LIGHT[1] + LIGHT[2]) / size;
        const lit = 0.24 + 0.86 * clamp01(facing * 0.75 + 0.25) ** 1.1;
        const shine = 60 * clamp01(facing) ** 26 * h;

        for (let level = 0; level < LEVELS; level++) {
          const strength = (level + 1) / LEVELS;
          const at = ((row * cell + py) * atlas.width + level * cell + px) * 4;
          for (let c = 0; c < 3; c++) {
            const own = INK[c] + (Math.min(255, base[c] * lit + shine) - INK[c]) * strength;
            image.data[at + c] = (own * cover + INK[c] * 0.4 * (1 - cover) * halo) / alpha;
          }
          image.data[at + 3] = alpha * 255;
        }
      }
    }
  }
  context.putImageData(image, 0, 0);
  return { atlas, cell };
}

/** The lit patch of lane under a ball, with the dark spot where it rests. Three wide, one high. */
export function bakeGround(width: number): HTMLCanvasElement {
  const ground = document.createElement('canvas');
  ground.width = Math.ceil(width);
  ground.height = Math.ceil(width / 3);
  const context = ground.getContext('2d');
  if (!context) { return ground; }
  context.scale(ground.width / 3, ground.height);
  const spot = (x: number, rx: number, ry: number, rgb: string, strength: number) => {
    context.save();
    context.translate(x, 0.5);
    context.scale(rx, ry);
    const fade = context.createRadialGradient(0, 0, 0, 0, 0, 1);
    for (const [stop, share] of [[0, 1], [0.2, 0.86], [0.4, 0.56], [0.6, 0.27], [0.8, 0.07], [1, 0]]) { fade.addColorStop(stop, `rgba(${rgb},${strength * share})`); }
    context.fillStyle = fade;
    context.fillRect(-1, -1, 2, 2);
    context.restore();
  };
  spot(1.5, 1.5, 0.5, '229,233,235', 0.15);
  spot(1.62, 0.85, 0.27, '6,9,11', 0.95);
  return ground;
}
