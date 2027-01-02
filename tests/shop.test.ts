import { describe, expect, it } from 'vitest';
import { newSave } from '../src/rules/save';
import { HORNS, takeCar, takeHorn } from '../src/rules/shop';
import { CAR_SPECS } from '../src/vehicles/catalog';

const dear = CAR_SPECS.find((c) => c.price > 100)!,
  first = CAR_SPECS.find((c) => c.price === 0)!,
  horn = HORNS.find((h) => h.price > 0)!;
const withMoney = (money: number) => Object.assign(newSave(), { money });

describe('the garage', () => {
  it('sells a car for exactly the money that one has, and not for one coin less', () => {
    const rich = withMoney(dear.price),
      poor = withMoney(dear.price - 1);
    expect(takeCar(rich, dear)).toBe('bought');
    expect([rich.money, rich.car]).toEqual([0, dear.id]);
    expect(rich.cars).toContain(dear.id);
    expect(takeCar(poor, dear)).toBeUndefined();
    expect([poor.money, poor.car]).toEqual([dear.price - 1, newSave().car]);
    expect(poor.cars).not.toContain(dear.id);
  });
  it('takes money only once', () => {
    const save = withMoney(dear.price * 2);
    takeCar(save, dear);
    takeCar(save, first);
    expect(takeCar(save, dear)).toBe('own');
    expect([save.money, save.car]).toEqual([dear.price, dear.id]);
    expect(save.cars.filter((id) => id === dear.id)).toHaveLength(1);
  });
  it('sells horns in the same way, and the last one chosen is the one that is heard', () => {
    const save = withMoney(horn.price);
    expect(takeHorn(save, horn)).toBe('bought');
    expect(takeHorn(save, horn)).toBe('own');
    expect([save.money, save.horn]).toEqual([0, horn.id]);
    expect(takeHorn(save, HORNS[0])).toBe('own');
    expect(save.horn).toBe(HORNS[0].id);
    expect(takeHorn(withMoney(horn.price - 1), horn)).toBeUndefined();
  });
});
