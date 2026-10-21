/**
 * Lengths for hot paths (G24). V8's Math.hypot is variadic and boxes its
 * arguments: about fifteen times slower than this, and it feeds the garbage
 * collector. Use these in code that runs per frame per figure.
 */
export function hypot(x: number, y: number): number {
  return Math.sqrt(x * x + y * y);
}

export function hypot3(x: number, y: number, z: number): number {
  return Math.sqrt(x * x + y * y + z * z);
}
