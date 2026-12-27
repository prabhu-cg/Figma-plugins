import { extractColorStyles, extractTextStyles, extractEffectStyles, extractGridStyles } from '@/plugin/extractor/styles';

describe('extractColorStyles', () => {
  it('returns empty array when figma has no paint styles', async () => {
    (global as any).figma.getLocalPaintStylesAsync.mockResolvedValue([]);
    expect((await extractColorStyles())).toEqual([]);
  });

  it('maps each paint style to a RawColorStyle with id, name, and paints', async () => {
    (global as any).figma.getLocalPaintStylesAsync.mockResolvedValue([
      {
        id: 'style-1',
        name: 'color/primary/500',
        paints: [{ type: 'SOLID', color: { r: 0.23, g: 0.51, b: 0.96 } }],
      },
    ]);
    const result = (await extractColorStyles());
    expect(result).toHaveLength(1);
    expect(result[0].id).toBe('style-1');
    expect(result[0].name).toBe('color/primary/500');
    expect((result[0].paints as any)[0].type).toBe('SOLID');
  });
});

describe('extractTextStyles', () => {
  it('returns empty array when figma has no text styles', async () => {
    (global as any).figma.getLocalTextStylesAsync.mockResolvedValue([]);
    expect((await extractTextStyles())).toEqual([]);
  });

  it('maps each text style preserving all properties', async () => {
    (global as any).figma.getLocalTextStylesAsync.mockResolvedValue([
      {
        id: 'text-1',
        name: 'text/heading/h1',
        fontName: { family: 'Inter', style: 'Bold' },
        fontSize: 32,
        lineHeight: { value: 40, unit: 'PIXELS' },
        letterSpacing: { value: -0.5, unit: 'PIXELS' },
        textCase: 'NONE',
        textDecoration: 'NONE',
      },
    ]);
    const result = (await extractTextStyles());
    expect(result).toHaveLength(1);
    expect(result[0].id).toBe('text-1');
    expect(result[0].fontSize).toBe(32);
    expect((result[0].fontName as any).family).toBe('Inter');
    expect((result[0].lineHeight as any).unit).toBe('PIXELS');
  });
});

describe('extractEffectStyles', () => {
  it('returns empty array when figma has no effect styles', async () => {
    (global as any).figma.getLocalEffectStylesAsync.mockResolvedValue([]);
    expect((await extractEffectStyles())).toEqual([]);
  });

  it('maps effect style id and name', async () => {
    (global as any).figma.getLocalEffectStylesAsync.mockResolvedValue([
      { id: 'eff-1', name: 'shadow/sm', effects: [] },
    ]);
    const result = (await extractEffectStyles());
    expect(result[0].id).toBe('eff-1');
  });
});

describe('extractGridStyles', () => {
  it('returns empty array when figma has no grid styles', async () => {
    (global as any).figma.getLocalGridStylesAsync.mockResolvedValue([]);
    expect((await extractGridStyles())).toEqual([]);
  });

  it('maps grid style id and layoutGrids array', async () => {
    (global as any).figma.getLocalGridStylesAsync.mockResolvedValue([
      { id: 'grid-1', name: 'grid/desktop', layoutGrids: [{ pattern: 'COLUMNS', count: 12, gutterSize: 16 }] },
    ]);
    const result = (await extractGridStyles());
    expect(result[0].id).toBe('grid-1');
    expect((result[0].grids as any)[0].count).toBe(12);
  });
});
