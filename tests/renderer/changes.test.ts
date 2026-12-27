import { formatDate, renderChangesSection } from '@/plugin/renderer/figma-insights';

const snap = (at: string) => ({ at, props: {}, variants: [], layers: [], specs: {} });

describe('formatDate', () => {
  it('writes dd/mmm/yyyy', () => {
    expect(formatDate('2026-12-27T12:00:00')).toBe('27/Dec/2026');
    expect(formatDate('2027-03-05T12:00:00')).toBe('05/Mar/2027');
  });
});

describe('renderChangesSection', () => {
  it('adds nothing when the component is unchanged', async () => {
    const doc = {} as any; // any attempt to draw on it would throw
    await expect(renderChangesSection(doc, snap('2026-12-01'), snap('2026-12-27'), 800)).resolves.toBeUndefined();
  });
});
