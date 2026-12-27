// Not every combination of variant properties exists in a component set, so an
// option is shown with the closest variant that has it. Pure, unit tested.

type Props = Record<string, string>;
export interface VariantLike { variantProperties: Props | null }

/** The variant with `key = value` that differs least from `base`. */
export function closestVariant<T extends VariantLike>(
  variants: T[],
  base: Props,
  key: string,
  value: string
): { variant: T; alsoChanged: string[] } | null {
  let best: { variant: T; alsoChanged: string[] } | null = null;
  for (const variant of variants) {
    const props = variant.variantProperties;
    if (!props || props[key] !== value) continue;
    const alsoChanged = Object.keys(props)
      .filter((k) => k !== key && props[k] !== base[k])
      .map((k) => `${k} = ${props[k]}`);
    if (!best || alsoChanged.length < best.alsoChanged.length) best = { variant, alsoChanged };
  }
  return best;
}
