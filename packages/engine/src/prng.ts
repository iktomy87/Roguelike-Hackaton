export interface RandomSource {
  next(): number;
  int(minInclusive: number, maxInclusive: number): number;
  pick<T>(items: readonly T[]): T;
}

/** FNV-1a de 32 bits: convierte una semilla de texto en un entero estable. */
export function hashString(input: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/** mulberry32: PRNG pequeño, rápido y determinista. Devuelve [0, 1). */
export function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class SeededRandom implements RandomSource {
  private readonly source: () => number;

  constructor(seed: string | number) {
    const numericSeed = typeof seed === 'string' ? hashString(seed) : seed >>> 0;
    this.source = mulberry32(numericSeed);
  }

  next(): number {
    return this.source();
  }

  int(minInclusive: number, maxInclusive: number): number {
    if (maxInclusive < minInclusive) {
      throw new Error(
        `Rango inválido: ${minInclusive} > ${maxInclusive}`,
      );
    }
    return minInclusive + Math.floor(this.next() * (maxInclusive - minInclusive + 1));
  }

  pick<T>(items: readonly T[]): T {
    if (items.length === 0) {
      throw new Error('pick() requiere al menos un elemento');
    }
    return items[this.int(0, items.length - 1)]!;
  }
}

export function createRng(seed: string | number): SeededRandom {
  return new SeededRandom(seed);
}

/** Semilla derivada por piso: mismo texto de entrada, misma semilla de salida. */
export function deriveSeed(seed: string, floor: number): string {
  return `${seed}::floor:${floor}`;
}
