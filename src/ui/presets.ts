import type { GenerationOptions } from '@/types/messages';

export type SectionKey = keyof GenerationOptions;
export type PresetId = 'overview' | 'handoff' | 'full';
export type Picks = Record<PresetId, SectionKey[]>;

export const CONTENT_KEYS: SectionKey[] = [
  'includeAnatomy', 'includeProps', 'includeRedlines', 'includeResize',
  'includeAccessibility', 'includeHealth', 'includeFoundations', 'includeModes',
];

const OVERVIEW: SectionKey[] = ['includeAnatomy', 'includeProps', 'includeAccessibility'];

export const PRESETS: Array<{ id: PresetId; label: string; output: string; keys: SectionKey[] }> = [
  {
    id: 'overview',
    label: 'Overview',
    output: 'What the component is: its parts, properties and variants, and accessibility.',
    keys: OVERVIEW,
  },
  {
    id: 'handoff',
    label: 'Developer handoff',
    output: 'The overview, plus measurements, resizing and token coverage for building it.',
    keys: [...OVERVIEW, 'includeHealth', 'includeRedlines', 'includeResize'],
  },
  {
    id: 'full',
    label: 'Full documentation',
    output: 'The handoff, plus your file’s colors and type, and each variable mode.',
    keys: CONTENT_KEYS,
  },
];

export const defaultPicks = (): Picks =>
  Object.fromEntries(PRESETS.map((p) => [p.id, p.keys])) as Picks;

/** The options to generate with: a tab's picked sections over the output settings. */
export function withPicks(options: GenerationOptions, keys: SectionKey[]): GenerationOptions {
  const next = { ...options } as any;
  CONTENT_KEYS.forEach((key) => { next[key] = keys.includes(key); });
  return next;
}
