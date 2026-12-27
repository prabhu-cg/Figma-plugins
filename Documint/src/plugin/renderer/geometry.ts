// Pure layout maths for the spec page. No Figma API, so it can be unit tested.

export interface Box { x: number; y: number; width: number; height: number }
export type Side = 'top' | 'bottom' | 'left' | 'right';

/**
 * Place badges along one axis: as close to `ideals` as possible, at least `gap`
 * apart, inside [lo, hi]. Returns positions in the order of the input.
 */
export function spread(ideals: number[], gap: number, lo: number, hi: number): number[] {
  const order = ideals.map((_, i) => i).sort((a, b) => ideals[a] - ideals[b]);
  const out = ideals.slice();
  let prev = -Infinity;
  order.forEach((i) => {
    out[i] = Math.max(ideals[i], lo, prev + gap);
    prev = out[i];
  });
  let next = Infinity;
  order.slice().reverse().forEach((i) => {
    out[i] = Math.min(out[i], hi, next - gap);
    next = out[i];
  });
  return out;
}

const spans = (a0: number, a1: number, v: number) => v > a0 && v < a1;

/**
 * Which edge of the component a part's leader line should exit from: the one
 * crossing the fewest other parts, then the nearest. `part` and `others` are
 * relative to the component's top-left corner.
 */
export function pickSide(part: Box, others: Box[], width: number, height: number): Side {
  const cx = part.x + part.width / 2;
  const cy = part.y + part.height / 2;
  const candidates: Array<{ side: Side; dist: number; blocks: (o: Box) => boolean }> = [
    { side: 'top', dist: part.y, blocks: (o) => spans(o.x, o.x + o.width, cx) && o.y + o.height <= part.y },
    { side: 'bottom', dist: height - part.y - part.height, blocks: (o) => spans(o.x, o.x + o.width, cx) && o.y >= part.y + part.height },
    { side: 'left', dist: part.x, blocks: (o) => spans(o.y, o.y + o.height, cy) && o.x + o.width <= part.x },
    { side: 'right', dist: width - part.x - part.width, blocks: (o) => spans(o.y, o.y + o.height, cy) && o.x >= part.x + part.width },
  ];
  const scored = candidates.map((c) => ({ side: c.side, score: others.filter(c.blocks).length * 10000 + c.dist }));
  return scored.sort((a, b) => a.score - b.score)[0].side;
}

/**
 * Where a new spec page goes: right of everything already on the canvas, with
 * its top aligned to earlier spec pages (or to the topmost content).
 */
export function farRightPosition(
  others: Box[],
  specs: Box[],
  margin: number
): { x: number; y: number } | null {
  if (others.length === 0) return null;
  const x = Math.max(...others.map((b) => b.x + b.width)) + margin;
  const y = Math.min(...(specs.length ? specs : others).map((b) => b.y));
  return { x: Math.round(x), y: Math.round(y) };
}
