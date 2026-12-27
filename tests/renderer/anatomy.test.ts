import { collectParts, extraParts } from '@/plugin/renderer/anatomy';

const solid = [{ type: 'SOLID', visible: true }];
const node = (name: string, type: string, extra: any = {}) => ({ name, type, width: 10, height: 10, fills: [], ...extra });

describe('collectParts', () => {
  const root = node('Alert', 'COMPONENT', {
    children: [
      node('Content', 'FRAME', {
        layoutMode: 'VERTICAL',
        children: [
          node('Heading', 'TEXT', { fills: solid }),
          node('Hidden', 'TEXT', { visible: false }),
          node('Button', 'INSTANCE', { children: [node('Label', 'TEXT')] }),
          node('Button', 'INSTANCE'),
        ],
      }),
    ],
  });
  const { parts, containers } = collectParts(root);

  it('marks visible leaves and nested components, not wrappers or internals', () => {
    expect(parts.map((p) => p.name)).toEqual(['Heading', 'Button']);
  });
  it('counts repeated parts once', () => {
    expect(parts[1].count).toBe(2);
  });
  it('lists unpainted auto-layout wrappers as containers', () => {
    expect(containers.map((c) => c.name)).toEqual(['Component', 'Content']);
  });
});

describe('extraParts', () => {
  const cursor = (name: string) => node(name, 'RECTANGLE', { width: 1, height: 20 });
  const variant = (name: string, children: any[]) => node(name, 'COMPONENT', { children });
  const base = variant('state=default', [cursor('Rectangle')]);
  const set = {
    type: 'COMPONENT_SET',
    children: [base, variant('state=active', [cursor('cursor')]), variant('state=error', [node('Alert', 'INSTANCE')])],
  };

  it('adds only parts that are new, and says when they appear', () => {
    const extras = extraParts(set, base, collectParts(base).parts);
    expect(extras.map((e) => [e.part.name, e.when])).toEqual([['Alert', 'state = error']]);
  });
});
