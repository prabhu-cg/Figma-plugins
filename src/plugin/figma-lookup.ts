// Under `documentAccess: dynamic-page`, Figma only offers async lookups for
// variables and styles. The renderer is synchronous, so everything it will ask
// for is fetched once up front and read from here.

const variables = new Map<string, any>();
const styles = new Map<string, any>();
let collections: any[] = [];

export const variableById = (id: string): any => variables.get(id) ?? null;
export const styleById = (id: string): any => styles.get(id) ?? null;
export const localCollections = (): any[] => collections;

/** Load the variables and styles referenced anywhere inside `roots`. */
export async function preloadLookups(roots: readonly any[]): Promise<void> {
  variables.clear();
  styles.clear();
  const variableIds = new Set<string>();
  const styleIds = new Set<string>();

  const addAlias = (value: any): void => {
    if (!value) return;
    if (Array.isArray(value)) value.forEach(addAlias);
    else if (typeof value.id === 'string') variableIds.add(value.id);
    else if (typeof value === 'object') Object.values(value).forEach(addAlias);
  };
  const visit = (node: any): void => {
    try {
      addAlias(node.boundVariables);
      for (const key of ['fillStyleId', 'strokeStyleId', 'textStyleId']) {
        const id = node[key];
        if (typeof id === 'string' && id) styleIds.add(id); // may be figma.mixed
      }
      (node.children || []).forEach(visit);
    } catch (_) { /* a layer that can't be read is simply not looked up */ }
  };
  roots.forEach(visit);

  await Promise.all([
    ...Array.from(variableIds, async (id) => {
      try {
        const found = await figma.variables.getVariableByIdAsync(id);
        if (found) variables.set(id, found);
      } catch (_) { /* e.g. an unavailable library */ }
    }),
    ...Array.from(styleIds, async (id) => {
      try {
        const found = await figma.getStyleByIdAsync(id);
        if (found) styles.set(id, found);
      } catch (_) { /* as above */ }
    }),
  ]);

  try {
    collections = await figma.variables.getLocalVariableCollectionsAsync();
  } catch (_) {
    collections = [];
  }
}
