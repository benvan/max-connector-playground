/**
 * Deterministic ID generation from composite keys.
 *
 * Uses Bun.hash for fast, stable hashing. Produces 16-char hex IDs.
 */

export function stableId(...parts: string[]): string {
  const input = parts.join("|");
  const hash = Bun.hash(input);
  return hash.toString(16).padStart(16, "0").slice(0, 16);
}
