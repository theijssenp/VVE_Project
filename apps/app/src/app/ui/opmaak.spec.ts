import { describe, expect, it } from 'vitest';

import { centenUit, euro, euroInvoer } from './opmaak.js';

describe('bedragen invoeren', () => {
  it.each([
    ['110', 11_000],
    ['110,5', 11_050],
    ['110,50', 11_050],
    ['€ 1.234,56', 123_456],
    ['1.234', 123_400],
    ['110.50', 11_050],
    ['0', 0],
    [' 33,33 ', 3_333],
  ])('%s → %i cent', (tekst, centen) => {
    expect(centenUit(tekst)).toBe(centen);
  });

  it.each(['', 'abc', '1,234', '-5', '12,3,4'])('weigert %j', (tekst) => {
    expect(centenUit(tekst)).toBeNull();
  });

  it('heen en terug', () => {
    expect(euroInvoer(132_000)).toBe('1.320,00');
    expect(centenUit(euroInvoer(132_000))).toBe(132_000);
    expect(euro(3_333)).toBe('€ 33,33');
  });
});
