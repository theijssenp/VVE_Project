/**
 * Wie mag waarheen, en waar begint iemand — één plek, pure functies.
 *
 * Bewust zonder Angular: dit zijn regels, geen schermdetails, en ze horen
 * getoetst te kunnen worden zonder router of browser. De schil, de
 * routebewaking en het startscherm lezen allemaal hieruit, zodat een menu-item
 * nooit naar een scherm wijst dat de bewaking daarna weigert.
 *
 * **Rollen per VvE.** Het profiel bevat één regel per lopende rol. Een
 * eigenaar heeft dus óók een regel (`rol: 'eigenaar'`) — de oude regel "heeft
 * een VvE-rol → beheerscherm" stuurde daardoor elke eigenaar naar het
 * beheerdersoverzicht, waar de server hem met 403 wegstuurde. Daarom wordt hier
 * onderscheiden tussen bestuursrollen en portaalrollen, gelijk aan
 * `VOLLEDIGE_ROLLEN` in de API (`gemeenschappelijk/auth/rechten.ts`).
 *
 * Dit stuurt alleen de navigatie. De afscherming zelf staat op de endpoints en
 * in RLS; een client die deze functies negeert, komt daarmee nergens.
 */
import type { Profiel, ProfielVve } from './auth.service.js';

export const START_INLOGGEN = '/inloggen';
export const START_BEHEER = '/beheer';
export const START_VVE = '/vve';
export const START_PORTAAL = '/portaal';
export const START_ACCOUNT = '/account';

/** Spiegel van `VOLLEDIGE_ROLLEN` in de API: wie de VvE mag beheren. */
export const BESTUURSROLLEN: ReadonlySet<string> = new Set([
  'beheerder',
  'voorzitter',
  'penningmeester',
  'secretaris',
  'bestuurslid',
  'kascommissie',
]);

/** Rollen die toegang geven tot het eigenaarsportaal. */
export const PORTAALROLLEN: ReadonlySet<string> = new Set(['eigenaar', 'bewoner']);

/** Eén VvE met alle lopende rollen die deze persoon erin heeft. */
export interface VveMetRollen {
  readonly vveId: string;
  readonly naam: string;
  readonly plaats: string | null;
  readonly status: 'actief' | 'gearchiveerd';
  readonly boekjaarStartmaand: number;
  readonly rollen: readonly string[];
  readonly bestuur: boolean;
  readonly portaal: boolean;
}

/** Voegt de rolregels uit het profiel samen tot één regel per VvE, in volgorde. */
export function vvesMetRollen(vves: readonly ProfielVve[]): VveMetRollen[] {
  const perVve = new Map<string, VveMetRollen & { rollen: string[] }>();
  for (const v of vves) {
    const bestaand = perVve.get(v.vveId);
    if (bestaand === undefined) {
      perVve.set(v.vveId, {
        vveId: v.vveId,
        naam: v.naam,
        plaats: v.plaats,
        status: v.status,
        boekjaarStartmaand: v.boekjaarStartmaand,
        rollen: [v.rol],
        bestuur: BESTUURSROLLEN.has(v.rol),
        portaal: PORTAALROLLEN.has(v.rol),
      });
    } else if (!bestaand.rollen.includes(v.rol)) {
      perVve.set(v.vveId, {
        ...bestaand,
        rollen: [...bestaand.rollen, v.rol],
        bestuur: bestaand.bestuur || BESTUURSROLLEN.has(v.rol),
        portaal: bestaand.portaal || PORTAALROLLEN.has(v.rol),
      });
    }
  }
  return [...perVve.values()];
}

/**
 * Welke VvE geldt als actief: de gevraagde als iemand daar een rol heeft,
 * anders de eerste. `null` als iemand in geen enkele VvE een rol heeft.
 */
export function kiesVve(
  vves: readonly VveMetRollen[],
  voorkeur: string | null,
  eis?: 'bestuur' | 'portaal',
): VveMetRollen | null {
  const geschikt = eis === undefined ? vves : vves.filter((v) => v[eis]);
  return geschikt.find((v) => v.vveId === voorkeur) ?? geschikt[0] ?? null;
}

export function startRoute(profiel: Profiel | null): string {
  if (profiel === null) return START_INLOGGEN;
  if (profiel.isApplicatiebeheerder) return START_BEHEER;
  const vves = vvesMetRollen(profiel.vves);
  if (vves.some((v) => v.bestuur)) return START_VVE;
  if (vves.some((v) => v.portaal)) return START_PORTAAL;
  // Geen enkele bruikbare rol: het accountscherm legt uit waarom er niets is.
  return START_ACCOUNT;
}

export type Icoon =
  'huis' | 'gebouw' | 'eenheden' | 'euro' | 'document' | 'persoon' | 'schild' | 'beheer';

export interface NavItem {
  readonly pad: string;
  readonly label: string;
  readonly icoon: Icoon;
  /** Alleen exact deze URL markeert het item als actief (geen subroutes). */
  readonly exact: boolean;
  /** Korte naam voor de tabbalk op de telefoon (zes items op 390 px). */
  readonly kort?: string;
}

/**
 * Het menu voor deze persoon in de actieve VvE. Alleen items die de
 * routebewaking ook doorlaat: een knop die op een weigering uitkomt, is een
 * foutmelding als functionaliteit.
 */
export function navigatie(profiel: Profiel | null, actief: VveMetRollen | null): NavItem[] {
  if (profiel === null) return [];
  const items: NavItem[] = [];
  if (actief?.bestuur === true) {
    items.push({ pad: START_VVE, label: 'Overzicht', icoon: 'gebouw', exact: true });
    items.push({
      pad: '/vve/eenheden',
      label: 'Wooneenheden',
      kort: 'Eenheden',
      icoon: 'eenheden',
      exact: false,
    });
    items.push({ pad: '/vve/bijdragen', label: 'Bijdragen', icoon: 'euro', exact: false });
  }
  if (actief?.portaal === true) {
    // Wie ook bestuurt, ziet zijn eigen woning als apart item; voor een
    // gewone eigenaar ís dit het overzicht.
    items.push({
      pad: START_PORTAAL,
      label: actief.bestuur ? 'Mijn woning' : 'Overzicht',
      kort: actief.bestuur ? 'Woning' : 'Overzicht',
      icoon: 'huis',
      exact: true,
    });
  }
  if (actief?.bestuur === true || actief?.portaal === true) {
    items.push({
      pad: '/documenten',
      label: 'Documenten',
      kort: 'Stukken',
      icoon: 'document',
      exact: false,
    });
  }
  if (profiel.isApplicatiebeheerder) {
    items.push({ pad: START_BEHEER, label: "Alle VvE's", icoon: 'beheer', exact: false });
  }
  items.push({
    pad: START_ACCOUNT,
    label: 'Mijn account',
    kort: 'Account',
    icoon: 'persoon',
    exact: false,
  });
  return items;
}

/** Leesbare naam van een rol, voor in de kop van de schil. */
export function rolLabel(rol: string): string {
  const namen: Record<string, string> = {
    beheerder: 'Beheerder',
    voorzitter: 'Voorzitter',
    penningmeester: 'Penningmeester',
    secretaris: 'Secretaris',
    bestuurslid: 'Bestuurslid',
    kascommissie: 'Kascommissie',
    eigenaar: 'Eigenaar',
    bewoner: 'Bewoner',
  };
  return namen[rol] ?? rol;
}

/**
 * Leest de `vve_id`-claim uit een access-token, alleen om te weten welke VvE
 * de server als actief beschouwt. Geen verificatie — dat doet de server; een
 * vervalste claim levert hier hooguit een verkeerd gemarkeerd menu op.
 */
export function vveIdUitToken(token: string | null): string | null {
  if (token === null) return null;
  const deel = token.split('.')[1];
  if (deel === undefined) return null;
  try {
    const json = atob(deel.replace(/-/g, '+').replace(/_/g, '/'));
    const claims = JSON.parse(json) as Record<string, unknown>;
    const vve = claims['vve_id'];
    return typeof vve === 'string' && /^\d+$/.test(vve) ? vve : null;
  } catch {
    return null;
  }
}
