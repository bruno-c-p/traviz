export type SeededRandom = {
  readonly below: (bound: number) => number;
  readonly pick: <T>(choices: readonly T[]) => T;
};

export function seededRandom(seed: number): SeededRandom {
  let current = seed >>> 0;

  const next = () => {
    current = (current + 0x6d2b79f5) >>> 0;
    let mixed = current;
    mixed = Math.imul(mixed ^ (mixed >>> 15), mixed | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);

    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };

  const below = (bound: number) => Math.floor(next() * bound);

  return {
    below,
    pick: <T>(choices: readonly T[]): T => {
      const choice = choices[below(choices.length)];

      if (choice === undefined) throw new Error("no choice to pick from");

      return choice;
    },
  };
}
