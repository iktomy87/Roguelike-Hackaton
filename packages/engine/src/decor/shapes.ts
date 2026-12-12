import type { RandomSource } from '../prng';
import type { RoomShape } from './types';

export function shapeFits(shape: RoomShape, width: number, height: number): boolean {
  switch (shape) {
    case 'rect':
      return width >= 1 && height >= 1;
    case 'L':
    case 'cross':
    case 'octagon':
      return width >= 4 && height >= 4;
  }
}

export function chooseShape(
  shapes: readonly RoomShape[],
  rng: RandomSource,
  width: number,
  height: number,
): RoomShape {
  const compatible = shapes.filter((shape) => shapeFits(shape, width, height));
  return compatible.length > 0 ? rng.pick(compatible) : 'rect';
}

export function buildShapeMask(
  shape: RoomShape,
  width: number,
  height: number,
): boolean[][] {
  const mask = Array.from({ length: height }, () =>
    Array.from({ length: width }, () => true),
  );

  if (shape === 'rect') {
    return mask;
  }

  if (shape === 'L') {
    const cutWidth = Math.max(1, Math.floor(width / 2));
    const cutHeight = Math.max(1, Math.floor(height / 2));
    for (let y = 0; y < cutHeight; y++) {
      for (let x = width - cutWidth; x < width; x++) {
        mask[y]![x] = false;
      }
    }
    return mask;
  }

  if (shape === 'cross') {
    const arm = Math.max(2, Math.floor(Math.min(width, height) / 3));
    const xStart = Math.floor((width - arm) / 2);
    const yStart = Math.floor((height - arm) / 2);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const inVertical = x >= xStart && x < xStart + arm;
        const inHorizontal = y >= yStart && y < yStart + arm;
        mask[y]![x] = inVertical || inHorizontal;
      }
    }
    return mask;
  }

  const cut = Math.max(1, Math.floor(Math.min(width, height) / 4));
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const inTop = y < cut;
      const inBottom = y >= height - cut;
      const inLeft = x < cut;
      const inRight = x >= width - cut;
      if ((inTop || inBottom) && (inLeft || inRight)) {
        mask[y]![x] = false;
      }
    }
  }
  return mask;
}
