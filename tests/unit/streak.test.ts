import { describe, expect, it } from 'vitest';
import { gardenOn } from '../../src/lib/streak';
import { MEADOW_SIZE, plantDay } from '../../src/lib/garden';

const today = '2027-01-02';
describe('the garden of days', () => {
  it('starts empty', () => expect(gardenOn(today, [])).toEqual({ health: 'new', days: [], canRevive: false }));
  it('counts days in a row across a new year', () => {
    expect(gardenOn(today, ['2026-12-31', '2027-01-02', '2027-01-01']).days).toEqual(['2026-12-31', '2027-01-01', '2027-01-02']);
  });
  it('stays alive all day while today is unwritten', () => {
    expect(gardenOn(today, ['2026-12-31', '2027-01-01'])).toMatchObject({ health: 'alive', days: { length: 2 } });
  });
  it('dries out after one missed day, and can be revived', () => {
    expect(gardenOn(today, ['2026-12-30', '2026-12-31'])).toMatchObject({ health: 'dry', days: { length: 2 }, canRevive: true });
  });
  it('cannot be revived after two missed days', () => {
    expect(gardenOn(today, ['2026-12-30'])).toMatchObject({ health: 'dry', canRevive: false });
  });
  it('starts again from one when today is kept after a gap', () => {
    expect(gardenOn(today, ['2026-12-20', '2026-12-21', today])).toMatchObject({ health: 'alive', days: [today] });
  });
  it('ignores days in the future', () => expect(gardenOn(today, ['2027-01-05']).health).toBe('new'));
  it('never moves an older flower as the garden grows', () => {
    const plot = { w: 390, ground: 300, topLeft: 150, topRight: 80 };
    const small = plantDay('2026-12-01', 0, 1, plot), big = plantDay('2026-12-01', 0, MEADOW_SIZE, plot);
    expect([big.x, big.y]).toEqual([small.x, small.y]);
  });
});
