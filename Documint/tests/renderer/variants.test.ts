import { closestVariant } from '@/plugin/renderer/variants';

const v = (type: string, state: string, toggle: string) => ({ variantProperties: { type, state, toggle } });
// state and toggle only exist in pairs, as in the Form Control set
const set = [v('radio', 'active', 'off'), v('radio', 'default', 'on'), v('checkbox', 'active', 'off'), v('checkbox', 'default', 'on')];
const base = set[0].variantProperties;

describe('closestVariant', () => {
  it('finds an option whose exact combination does not exist, and says what else changed', () => {
    expect(closestVariant(set, base, 'state', 'default')).toEqual({ variant: set[1], alsoChanged: ['toggle = on'] });
  });
  it('changes nothing else when it does not have to', () => {
    expect(closestVariant(set, base, 'type', 'checkbox')).toEqual({ variant: set[2], alsoChanged: [] });
  });
});
