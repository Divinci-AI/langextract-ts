/**
 * Minimal port of Python's `difflib.SequenceMatcher`.
 *
 * Only the methods needed by the resolver are implemented:
 * - `setSeqs(a, b)` — set the sequences to compare
 * - `getMatchingBlocks()` — find matching subsequences
 * - `ratio()` — compute similarity ratio
 *
 * Algorithm: Find longest common subsequences using the "patience"
 * approach with an autojunk heuristic from Python's difflib.
 *
 * @module
 */

/** A matching block: `[aStart, bStart, length]`. */
export type MatchingBlock = [number, number, number];

/**
 * Compute the longest common subsequences between two sequences.
 *
 * Port of Python's `difflib.SequenceMatcher` — only the subset needed
 * by the LangExtract resolver.
 */
export class SequenceMatcher<T = string> {
  private a: T[] = [];
  private b: T[] = [];
  private b2j: Map<T, number[]> = new Map();
  private cachedBlocks: MatchingBlock[] | null = null;

  constructor(
    a?: T[],
    b?: T[],
    private isJunk?: ((item: T) => boolean) | null,
    private autoJunk: boolean = true,
  ) {
    if (a && b) {
      this.setSeqs(a, b);
    }
  }

  /** Set both sequences. Recomputes the b-to-indices map. */
  setSeqs(a: T[], b: T[]): void {
    this.a = a;
    this.setSeqB(b);
  }

  /** Set sequence A only. */
  setSeqA(a: T[]): void {
    this.a = a;
    this.cachedBlocks = null;
  }

  /** Set sequence B and rebuild the index. */
  setSeqB(b: T[]): void {
    this.b = b;
    this.cachedBlocks = null;
    this.chainB();
  }

  /**
   * Build a map from `b[j]` to the list of indices `j` where `b[j]` appears.
   *
   * Implements Python's autojunk: if b has >= 200 elements, any element
   * appearing in more than 1% of b is "popular" and excluded from matching
   * to prevent O(n^2) worst cases.
   */
  private chainB(): void {
    const b = this.b;
    const b2j = new Map<T, number[]>();

    for (let i = 0; i < b.length; i++) {
      const elem = b[i] as T;
      const indices = b2j.get(elem);
      if (indices) {
        indices.push(i);
      } else {
        b2j.set(elem, [i]);
      }
    }

    // Autojunk heuristic
    if (this.autoJunk && b.length >= 200) {
      const threshold = Math.floor(b.length / 100) + 1;
      for (const [elem, indices] of b2j) {
        if (indices.length > threshold) {
          b2j.delete(elem);
        }
      }
    }

    // Remove junk elements
    if (this.isJunk) {
      for (const [elem] of b2j) {
        if (this.isJunk(elem)) {
          b2j.delete(elem);
        }
      }
    }

    this.b2j = b2j;
  }

  /**
   * Find the longest matching block in `a[alo:ahi]` and `b[blo:bhi]`.
   *
   * Returns `[i, j, k]` such that `a[i:i+k]` equals `b[j:j+k]`,
   * where `k` is maximized.
   */
  private findLongestMatch(
    alo: number,
    ahi: number,
    blo: number,
    bhi: number,
  ): MatchingBlock {
    let bestI = alo;
    let bestJ = blo;
    let bestSize = 0;

    // j2len: for each j in b, length of longest match ending at a[i] and b[j]
    let j2len = new Map<number, number>();

    for (let i = alo; i < ahi; i++) {
      const newJ2len = new Map<number, number>();
      const indices = this.b2j.get(this.a[i] as T);
      if (indices) {
        for (const j of indices) {
          if (j < blo) continue;
          if (j >= bhi) break;
          const k = (j2len.get(j - 1) ?? 0) + 1;
          newJ2len.set(j, k);
          if (k > bestSize) {
            bestI = i - k + 1;
            bestJ = j - k + 1;
            bestSize = k;
          }
        }
      }
      j2len = newJ2len;
    }

    return [bestI, bestJ, bestSize];
  }

  /**
   * Return list of triples `[i, j, n]` where `a[i:i+n]` equals `b[j:j+n]`.
   *
   * The last triple is always a sentinel `[a.length, b.length, 0]`.
   * Blocks are sorted by `(i, j, n)` and non-overlapping.
   */
  getMatchingBlocks(): MatchingBlock[] {
    if (this.cachedBlocks !== null) return this.cachedBlocks;

    const queue: Array<[number, number, number, number]> = [
      [0, this.a.length, 0, this.b.length],
    ];
    const matching: MatchingBlock[] = [];

    while (queue.length > 0) {
      const [alo, ahi, blo, bhi] = queue.pop()!;
      const [i, j, k] = this.findLongestMatch(alo, ahi, blo, bhi);
      if (k > 0) {
        matching.push([i, j, k]);
        if (alo < i && blo < j) queue.push([alo, i, blo, j]);
        if (i + k < ahi && j + k < bhi) queue.push([i + k, ahi, j + k, bhi]);
      }
    }

    // Sort by position in a
    matching.sort((a, b) => a[0] - b[0] || a[1] - b[1]);

    // Collapse adjacent equal blocks
    const collapsed: MatchingBlock[] = [];
    let [ci, cj, ck] = [0, 0, 0];
    for (const [mi, mj, mk] of matching) {
      if (ci + ck === mi && cj + ck === mj) {
        ck += mk;
      } else {
        if (ck) collapsed.push([ci, cj, ck]);
        [ci, cj, ck] = [mi, mj, mk];
      }
    }
    if (ck) collapsed.push([ci, cj, ck]);

    // Add sentinel
    collapsed.push([this.a.length, this.b.length, 0]);

    this.cachedBlocks = collapsed;
    return this.cachedBlocks;
  }

  /**
   * Return a similarity ratio in `[0, 1]`.
   *
   * `2.0 * M / T` where M = number of matching elements, T = total elements.
   */
  ratio(): number {
    const matches = this.getMatchingBlocks().reduce(
      (sum, [, , n]) => sum + n,
      0,
    );
    const total = this.a.length + this.b.length;
    return total === 0 ? 1.0 : (2.0 * matches) / total;
  }
}
