// Runs a whole generation with every section on, against a fake Figma that only
// offers the APIs available under `documentAccess: dynamic-page`.
import { readFileSync, readdirSync, statSync } from 'fs';
import { join } from 'path';
import { generateDocumentation } from '@/plugin/controller';

let nextId = 0;
const byId = new Map<string, any>();

function node(type: string, props: Record<string, any> = {}): any {
  const data: Record<string, string> = {};
  const n: any = {
    id: `n${nextId++}`, type, name: type, visible: true, x: 0, y: 0, width: 100, height: 40,
    fills: [], strokes: [], effects: [], boundVariables: {}, layoutMode: 'NONE', parent: null, children: [],
    itemSpacing: 0, paddingTop: 0, paddingBottom: 0, paddingLeft: 0, paddingRight: 0, cornerRadius: 0,
    appendChild(child: any) { child.parent?.removeChild(child); child.parent = n; n.children.push(child); },
    insertChild(i: number, child: any) { child.parent?.removeChild(child); child.parent = n; n.children.splice(i, 0, child); },
    removeChild(child: any) { n.children = n.children.filter((c: any) => c !== child); },
    remove() { n.parent?.removeChild(n); },
    resize(w: number, h: number) { n.width = w; n.height = h; },
    resizeWithoutConstraints(w: number, h: number) { n.resize(w, h); },
    rescale(f: number) { n.width *= f; n.height *= f; },
    setPluginData(k: string, v: string) { data[k] = v; },
    getPluginData(k: string) { return data[k] || ''; },
    setProperties() {},
    setExplicitVariableModeForCollection() {},
    findAll: (test?: (c: any) => boolean) => all(n).slice(1).filter((c) => !test || test(c)),
    findOne: (test: (c: any) => boolean) => all(n).slice(1).find(test) || null,
    get absoluteBoundingBox() {
      let x = n.x, y = n.y;
      for (let p = n.parent; p && p.type !== 'PAGE'; p = p.parent) { x += p.x; y += p.y; }
      return { x, y, width: n.width, height: n.height };
    },
    ...props,
  };
  byId.set(n.id, n);
  return n;
}
const all = (n: any): any[] => [n, ...n.children.flatMap(all)];

function component(name: string, state: string): any {
  const c = node('COMPONENT', {
    name, width: 240, height: 56, layoutMode: 'HORIZONTAL', variantProperties: { state },
    paddingLeft: 12, paddingRight: 12, itemSpacing: 8, cornerRadius: 8,
  });
  c.appendChild(node('TEXT', {
    name: 'Label', characters: 'Label', fontSize: 14, fontName: { family: 'Inter', style: 'Regular' },
    textStyleId: 'style-text', fills: [{ type: 'SOLID', color: { r: 0, g: 0, b: 0 } }], x: 12, y: 18, width: 80, height: 20,
  }));
  c.appendChild(node('RECTANGLE', {
    name: 'Control', x: 180, y: 16, width: 48, height: 24, fillStyleId: 'style-fill',
    fills: [{ type: 'SOLID', color: { r: 0.8, g: 0.3, b: 0 } }], boundVariables: { fills: [{ id: 'var-1' }] },
  }));
  c.createInstance = () => {
    const copy = (s: any): any => {
      const out = node(s === c ? 'INSTANCE' : s.type, {
        ...Object.fromEntries(['name', 'width', 'height', 'x', 'y', 'fills', 'boundVariables', 'fillStyleId', 'textStyleId',
          'characters', 'fontSize', 'fontName', 'layoutMode'].filter((k) => k in s).map((k) => [k, s[k]])),
      });
      s.children.forEach((child: any) => out.appendChild(copy(child)));
      return out;
    };
    const instance = copy(c);
    figma.currentPage.appendChild(instance);
    return instance;
  };
  return c;
}

beforeAll(() => {
  const page = node('PAGE', { name: 'Page 1', selection: [] });
  const variable = { id: 'var-1', name: 'color/brand', variableCollectionId: 'coll', resolvedType: 'COLOR', valuesByMode: {} };
  (global as any).figma = {
    mixed: Symbol('mixed'),
    currentPage: page,
    root: { name: 'File', children: [page] },
    viewport: { scrollAndZoomIntoView: jest.fn(), center: { x: 0, y: 0 }, zoom: 1 },
    createFrame: () => node('FRAME'),
    createText: () => node('TEXT', { characters: '', fontSize: 12, fontName: { family: 'Inter', style: 'Regular' } }),
    createRectangle: () => node('RECTANGLE'),
    createEllipse: () => node('ELLIPSE'),
    createLine: () => node('LINE'),
    createVector: () => node('VECTOR'),
    createNodeFromSvg: () => node('FRAME'),
    loadFontAsync: jest.fn(async () => {}),
    notify: jest.fn(),
    getNodeByIdAsync: async (id: string) => byId.get(id) ?? null,
    getStyleByIdAsync: async (id: string) => ({ id, name: `name of ${id}` }),
    getLocalPaintStylesAsync: async () => [],
    getLocalTextStylesAsync: async () => [],
    getLocalEffectStylesAsync: async () => [],
    getLocalGridStylesAsync: async () => [],
    variables: {
      getVariableByIdAsync: async (id: string) => (id === 'var-1' ? variable : null),
      getLocalVariableCollectionsAsync: async () => [{ id: 'coll', name: 'Theme', modes: [{ modeId: 'l', name: 'Light' }, { modeId: 'd', name: 'Dark' }] }],
      getLocalVariablesAsync: async () => [],
    },
  };
});

const EVERYTHING = {
  includeAnatomy: true, includeProps: true, includeAccessibility: true, includeFoundations: true, includeModes: true,
  includeHealth: true, includeResize: true, includeRedlines: true, exportDataJson: true, themeFromDesignSystem: true,
};

it('draws a full spec for a component set', async () => {
  const set = node('COMPONENT_SET', { name: 'Form control', width: 280, height: 160 });
  ['default', 'active'].forEach((state) => set.appendChild(component(`state=${state}`, state)));
  set.defaultVariant = set.children[0];
  set.componentPropertyDefinitions = { state: { type: 'VARIANT', defaultValue: 'default', variantOptions: ['default', 'active'] } };
  figma.currentPage.appendChild(set);
  const warn = jest.spyOn(console, 'warn');
  const error = jest.spyOn(console, 'error');

  const result = await generateDocumentation([set], EVERYTHING, () => {});

  expect(result.exports.figmaPageId).toBe(figma.currentPage.id);
  const doc: any = figma.currentPage.children.find((n: any) => n.name === 'Form control — Specs');
  expect(doc).toBeDefined();
  const text = all(doc).filter((n) => n.type === 'TEXT').map((n) => n.characters);
  for (const heading of ['Anatomy', 'Properties', 'Variants', 'Accessibility']) expect(text).toContain(heading);
  expect(text.join('\n')).toContain('color/brand'); // preloaded variable reached the page
  expect(JSON.parse(result.exports.json!).domains.components.components).toHaveLength(1);
  expect(warn).not.toHaveBeenCalled();
  expect(error).not.toHaveBeenCalled();
});

it('draws a spec for a lone component', async () => {
  const c = component('Button', 'default');
  figma.currentPage.appendChild(c);
  const result = await generateDocumentation([c], EVERYTHING, () => {});
  expect(result.exports.figmaPageId).toBeDefined();
});

it('explains an empty or unsupported selection', async () => {
  await expect(generateDocumentation([node('RECTANGLE')], EVERYTHING, () => {})).rejects.toThrow('Select a component');
});

it('uses none of the calls that throw under dynamic-page access', () => {
  const files = (dir: string): string[] =>
    readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? files(join(dir, f)) : [join(dir, f)]));
  const banned = /\bfigma\.(getNodeById|getStyleById|getLocal\w+Styles|variables\.(getVariableById|getLocalVariables|getLocalVariableCollections))\(|figma\.currentPage\s*=[^=]/;
  expect(files('src').filter((f) => banned.test(readFileSync(f, 'utf8')))).toEqual([]);
});
