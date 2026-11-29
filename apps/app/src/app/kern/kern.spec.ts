/**
 * Tests voor de beveiligingsrelevante kern van de clientschil (F11).
 *
 * Deze modules zijn bewust vrij van Angular, zodat het gedrag dat er echt toe
 * doet — waar tokens blijven, hoe vaak er ververst wordt, wat een gebruiker te
 * zien krijgt bij een fout — zonder browser te toetsen is.
 */
import { describe, expect, it, vi } from 'vitest';

import {
  CookieTokenOpslag,
  GeheugenAccessToken,
  VeiligeOpslagTokenOpslag,
} from './token-opslag.js';
import { EnkeleVerversing, magVerversen, metTijdslimiet } from './verversing.js';
import { isSessieVerlopen, naarApiFout } from './fout.js';
import { kiesVve, navigatie, startRoute, vveIdUitToken, vvesMetRollen } from './start-route.js';
import type { Profiel, ProfielVve } from './auth.service.js';

describe('Tokenopslag (spec §7.6)', () => {
  it('bewaart het refresh-token op web nergens: dat is de httpOnly-cookie', async () => {
    const opslag = new CookieTokenOpslag();
    await opslag.bewaarRefresh('geheim-token');
    await expect(opslag.leesRefresh()).resolves.toBeNull();
  });

  it('valt op native niet stilletjes terug op onveilige opslag', async () => {
    const opslag = new VeiligeOpslagTokenOpslag();
    await expect(opslag.bewaarRefresh('t')).rejects.toThrow(/nog niet gekoppeld/);
  });

  it('houdt het access-token alleen in het geheugen', () => {
    const geheugen = new GeheugenAccessToken();
    expect(geheugen.aanwezig).toBe(false);
    geheugen.zet('abc');
    expect(geheugen.lees()).toBe('abc');
    geheugen.zet(null);
    expect(geheugen.aanwezig).toBe(false);
  });

  it('raakt localStorage en sessionStorage niet aan', async () => {
    // Alles wat JavaScript kan lezen, kan een XSS-fout ook lezen (§7.6).
    const opslag = new CookieTokenOpslag();
    const winkel = { setItem: vi.fn(), getItem: vi.fn(), removeItem: vi.fn() };
    vi.stubGlobal('localStorage', winkel);
    vi.stubGlobal('sessionStorage', winkel);
    await opslag.bewaarRefresh('geheim');
    await opslag.leesRefresh();
    await opslag.wis();
    expect(winkel.setItem).not.toHaveBeenCalled();
    expect(winkel.getItem).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});

describe('Enkelvoudige verversing (spec §7.6)', () => {
  it('wisselt het refresh-token maar één keer in bij gelijktijdige 401-en', async () => {
    // Twee keer inwisselen leest de server als tokendiefstal: die trekt dan de
    // hele familie in en logt de gebruiker overal uit.
    const verversing = new EnkeleVerversing();
    let aanroepen = 0;
    const ververs = async (): Promise<string> => {
      aanroepen += 1;
      await new Promise((r) => setTimeout(r, 5));
      return 'nieuw-token';
    };

    const uitkomsten = await Promise.all(
      Array.from({ length: 8 }, () => verversing.voerUit(ververs)),
    );

    expect(aanroepen).toBe(1);
    expect(uitkomsten.every((t) => t === 'nieuw-token')).toBe(true);
  });

  it('laat een volgende ronde weer toe nadat de vorige klaar is', async () => {
    const verversing = new EnkeleVerversing();
    let aanroepen = 0;
    const ververs = (): Promise<string> => {
      aanroepen += 1;
      return Promise.resolve('t');
    };
    await verversing.voerUit(ververs);
    await verversing.voerUit(ververs);
    expect(aanroepen).toBe(2);
    expect(verversing.loopt).toBe(false);
  });

  it('geeft de lus vrij als het verversen faalt', async () => {
    const verversing = new EnkeleVerversing();
    await expect(verversing.voerUit(() => Promise.reject(new Error('stuk')))).rejects.toThrow();
    expect(verversing.loopt).toBe(false);
  });

  it('vervest niet op de auth-endpoints zelf', () => {
    expect(magVerversen('/api/auth/verversen')).toBe(false);
    expect(magVerversen('/api/auth/inloggen')).toBe(false);
    expect(magVerversen('/api/auth/mfa')).toBe(false);
    expect(magVerversen('/api/notas/123')).toBe(true);
  });
});

describe('Foutafhandeling (spec §8.2)', () => {
  it('neemt de melding van de server over, inclusief referentie', () => {
    const fout = naarApiFout(403, {
      code: 'recht.ontbreekt',
      melding: 'U heeft geen toegang.',
      referentie: 'abc-123',
    });
    expect(fout).toEqual({
      code: 'recht.ontbreekt',
      melding: 'U heeft geen toegang.',
      referentie: 'abc-123',
      status: 403,
    });
  });

  it('valt terug op een korte tekst als de server niets bruikbaars gaf', () => {
    const fout = naarApiFout(500, '<html>Internal Server Error</html>');
    expect(fout.code).toBe('onbekend');
    expect(fout.melding).not.toContain('html');
    expect(fout.referentie).toBeNull();
  });

  it('herkent een verlopen sessie alleen aan een 401', () => {
    expect(isSessieVerlopen(naarApiFout(401, null))).toBe(true);
    expect(isSessieVerlopen(naarApiFout(403, null))).toBe(false);
  });
});

describe('Startscherm per rol (spec §9: twee schillen)', () => {
  const vveRol: ProfielVve = {
    vveId: '1',
    naam: 'VvE Zonnehof',
    plaats: 'Utrecht',
    status: 'actief',
    boekjaarStartmaand: 1,
    rol: 'beheerder',
  };
  const profiel = (velden: Partial<Profiel>): Profiel => ({
    persoonId: '1',
    email: 'iemand@voorbeeld.nl',
    naam: 'Iemand',
    isApplicatiebeheerder: false,
    wachtwoordWijzigenVerplicht: false,
    vves: [],
    ...velden,
  });

  it('stuurt de applicatiebeheerder naar de beheeromgeving', () => {
    expect(startRoute(profiel({ isApplicatiebeheerder: true }))).toBe('/beheer');
  });

  it('stuurt een VvE-beheerder naar zijn eigen VvE en niet naar het opvoerscherm', () => {
    // De kern van de bug: /beheer is het scherm waar VvE's worden opgevoerd.
    // Daar hoort alleen de applicatiebeheerder te komen.
    expect(startRoute(profiel({ vves: [vveRol] }))).toBe('/vve');
  });

  it('stuurt een eigenaar naar het portaal, niet naar het beheerscherm', () => {
    // De oorspronkelijke klacht: elke eigenaar heeft een rolregel
    // (`rol: 'eigenaar'`) en kwam daardoor op /vve terecht, waar de server
    // hem met 403 wegstuurde.
    expect(startRoute(profiel({ vves: [{ ...vveRol, rol: 'eigenaar' }] }))).toBe('/portaal');
  });

  it('stuurt iemand zonder enige rol naar zijn account in plaats van een leeg portaal', () => {
    expect(startRoute(profiel({}))).toBe('/account');
  });

  it('laat een bestuursrol voor een eigenaarsrol gaan', () => {
    const vves = [
      { ...vveRol, rol: 'eigenaar' },
      { ...vveRol, rol: 'penningmeester' },
    ];
    expect(startRoute(profiel({ vves }))).toBe('/vve');
  });

  it('laat de applicatiebeheerder vóór een eigen VvE-rol gaan', () => {
    expect(startRoute(profiel({ isApplicatiebeheerder: true, vves: [vveRol] }))).toBe('/beheer');
  });

  it('stuurt zonder profiel naar het inlogscherm', () => {
    expect(startRoute(null)).toBe('/inloggen');
  });

  it('stuurt een beheerder van een gearchiveerde VvE nog steeds naar zijn overzicht', () => {
    // Daar staat waarom hij niets kan; op /beheer zou hij een 403 krijgen.
    expect(startRoute(profiel({ vves: [{ ...vveRol, status: 'gearchiveerd' }] }))).toBe('/vve');
  });
});

describe('Navigatie per rol', () => {
  const regel = (vveId: string, rol: string): ProfielVve => ({
    vveId,
    naam: `VvE ${vveId}`,
    plaats: null,
    status: 'actief',
    boekjaarStartmaand: 1,
    rol,
  });
  const profiel = (velden: Partial<Profiel>): Profiel => ({
    persoonId: '1',
    email: 'iemand@voorbeeld.nl',
    naam: 'Iemand',
    isApplicatiebeheerder: false,
    wachtwoordWijzigenVerplicht: false,
    vves: [],
    ...velden,
  });
  const paden = (p: Profiel, voorkeur: string | null = null): string[] =>
    navigatie(p, kiesVve(vvesMetRollen(p.vves), voorkeur)).map((i) => i.pad);

  it('voegt meerdere rollen in dezelfde VvE samen tot één VvE', () => {
    const vves = vvesMetRollen([
      regel('1', 'eigenaar'),
      regel('1', 'beheerder'),
      regel('2', 'eigenaar'),
    ]);
    expect(vves.map((v) => v.vveId)).toEqual(['1', '2']);
    expect(vves[0]).toMatchObject({
      bestuur: true,
      portaal: true,
      rollen: ['eigenaar', 'beheerder'],
    });
  });

  it('toont een eigenaar geen beheerschermen', () => {
    expect(paden(profiel({ vves: [regel('1', 'eigenaar')] }))).toEqual([
      '/portaal',
      '/documenten',
      '/account',
    ]);
  });

  it('geeft een beheerder die ook eigenaar is óók zijn eigen woning', () => {
    const p = profiel({ vves: [regel('1', 'beheerder'), regel('1', 'eigenaar')] });
    expect(paden(p)).toEqual([
      '/vve',
      '/vve/eenheden',
      '/vve/bijdragen',
      '/portaal',
      '/documenten',
      '/account',
    ]);
  });

  it('volgt de actieve VvE: in de andere VvE alleen het portaal', () => {
    const p = profiel({ vves: [regel('1', 'beheerder'), regel('2', 'eigenaar')] });
    expect(paden(p, '2')).toEqual(['/portaal', '/documenten', '/account']);
  });

  it('toont de applicatiebeheerder het VvE-beheer naast zijn eigen rollen', () => {
    const p = profiel({ isApplicatiebeheerder: true, vves: [regel('1', 'eigenaar')] });
    expect(paden(p)).toEqual(['/portaal', '/documenten', '/beheer', '/account']);
  });

  it('kiest bij een eis de eerste geschikte VvE als de voorkeur niet past', () => {
    const vves = vvesMetRollen([regel('1', 'eigenaar'), regel('2', 'beheerder')]);
    expect(kiesVve(vves, '1', 'bestuur')?.vveId).toBe('2');
    expect(kiesVve(vves, '1', 'portaal')?.vveId).toBe('1');
    expect(kiesVve([], null)).toBeNull();
  });

  it('leest de vve_id-claim uit een token en negeert rommel', () => {
    const b64 = (o: object): string =>
      btoa(JSON.stringify(o)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    expect(vveIdUitToken(`x.${b64({ vve_id: '42' })}.y`)).toBe('42');
    expect(vveIdUitToken(`x.${b64({ sub: '1' })}.y`)).toBeNull();
    expect(vveIdUitToken('geen-token')).toBeNull();
    expect(vveIdUitToken(null)).toBeNull();
  });
});

describe('Sessieherstel bij opstarten (spec §7.6)', () => {
  it('geeft het token terug wanneer de verversing op tijd klaar is', async () => {
    await expect(metTijdslimiet(Promise.resolve('vers-token'), 1000, null)).resolves.toBe(
      'vers-token',
    );
  });

  it('geeft na de tijdslimiet op, zodat een trage server geen wit scherm oplevert', async () => {
    vi.useFakeTimers();
    try {
      const nooit = new Promise<string | null>(() => {
        /* antwoordt nooit */
      });
      const uitkomst = metTijdslimiet(nooit, 8000, null);
      await vi.advanceTimersByTimeAsync(8000);
      await expect(uitkomst).resolves.toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it('telt een fout als "niet gelukt" in plaats van hem door te laten slaan', async () => {
    // Bij het opstarten valt er met een fout niets te beginnen: de gebruiker
    // hoort dan gewoon het inlogscherm te zien.
    await expect(metTijdslimiet(Promise.reject(new Error('netwerk')), 1000, null)).resolves.toBe(
      null,
    );
  });

  it('laat een laat antwoord geen onbehandelde afwijzing achter', async () => {
    // Komt de fout ná de tijdslimiet binnen, dan is de race al beslist. Zonder
    // eigen vangnet zou dat een unhandled rejection zijn.
    vi.useFakeTimers();
    const laat = new Promise<string | null>((_, af) => {
      setTimeout(() => {
        af(new Error('te laat'));
      }, 5000);
    });
    try {
      const uitkomst = metTijdslimiet(laat, 1000, null);
      await vi.advanceTimersByTimeAsync(6000);
      await expect(uitkomst).resolves.toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it('laat twee gelijktijdige verversingen op één verzoek uitkomen', async () => {
    // Twee keer hetzelfde refresh-token inwisselen leest de server als diefstal
    // en trekt de hele familie in. Opstartherstel en interceptor delen daarom
    // dezelfde poort.
    const poort = new EnkeleVerversing();
    let aanroepen = 0;
    const ververs = async (): Promise<string> => {
      aanroepen += 1;
      await Promise.resolve();
      return 'token';
    };
    const [a, b] = await Promise.all([poort.voerUit(ververs), poort.voerUit(ververs)]);
    expect(aanroepen).toBe(1);
    expect(a).toBe('token');
    expect(b).toBe('token');
  });
});
