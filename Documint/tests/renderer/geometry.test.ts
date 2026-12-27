import { spread, pickSide, farRightPosition } from '@/plugin/renderer/geometry';

describe('spread', () => {
  it('separates crowded badges and keeps input order', () => {
    expect(spread([50, 50, 52], 30, 0, 200)).toEqual([50, 80, 110]);
  });
  it('pulls badges back inside the far bound', () => {
    expect(spread([190, 195], 30, 0, 200)).toEqual([170, 200]);
  });
});

describe('pickSide', () => {
  const box = (x: number, y: number, width = 20, height = 20) => ({ x, y, width, height });
  it('uses the nearest edge', () => {
    expect(pickSide(box(2, 70), [], 600, 200)).toBe('left');
  });
  it('avoids an edge whose leader would cross another part', () => {
    const heading = box(100, 20, 300, 20);
    const subtext = box(100, 45, 300, 40);
    expect(pickSide(subtext, [heading], 600, 200)).not.toBe('top');
  });
});

describe('farRightPosition', () => {
  const frame = (x: number, y: number) => ({ x, y, width: 100, height: 100 });
  it('goes past the rightmost frame, level with earlier specs', () => {
    expect(farRightPosition([frame(0, -40), frame(900, 300)], [frame(900, 300)], 200))
      .toEqual({ x: 1200, y: 300 });
  });
  it('stays put on an empty page', () => {
    expect(farRightPosition([], [], 200)).toBeNull();
  });
});
