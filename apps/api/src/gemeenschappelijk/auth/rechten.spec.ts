import { describe, expect, it } from 'vitest';

import { rolHeeftRecht } from './rechten.js';

describe('rechten van eigenaar en bewoner', () => {
  it.each(['eigenaar', 'bewoner'])('%s mag documenten lezen, niet uploaden', (rol) => {
    expect(rolHeeftRecht([rol], 'document.lezen')).toBe(true);
    expect(rolHeeftRecht([rol], 'document.wijzigen')).toBe(false);
  });

  it('eigenaar komt niet bij bestuursfuncties', () => {
    for (const recht of ['bijdrage.lezen', 'bijdrage.wijzigen', 'nota.genereren']) {
      expect(rolHeeftRecht(['eigenaar'], recht)).toBe(false);
    }
  });

  it('bestuur mag alles, onbekende rol niets', () => {
    expect(rolHeeftRecht(['secretaris'], 'document.wijzigen')).toBe(true);
    expect(rolHeeftRecht(['iets_nieuws'], 'document.lezen')).toBe(false);
  });
});
