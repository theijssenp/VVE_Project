/**
 * Routebewaking. Zonder sessie naar het inlogscherm, met openstaande MFA
 * daarheen, en op een scherm dat niet bij iemands rol hoort naar zijn eigen
 * startscherm. Welke rol waar hoort staat in `start-route.ts`; hier wordt het
 * alleen toegepast.
 */
import { inject } from '@angular/core';
import { Router, type CanActivateFn, type UrlTree } from '@angular/router';

import { AuthService } from './auth.service.js';
import { kiesVve, startRoute, vvesMetRollen } from './start-route.js';

export const vereistSessie: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  if (!auth.ingelogd()) return router.createUrlTree(['/inloggen']);
  if (auth.mfaVereist()) return router.createUrlTree(['/mfa']);
  return true;
};

/**
 * Zorgt dat het profiel geladen is voordat een scherm erop bouwt. Bij een
 * mislukking géén doorgang: zonder te weten wie iemand is, valt niet te zeggen
 * welk scherm bij hem hoort.
 */
async function metProfiel(auth: AuthService): Promise<boolean> {
  if (auth.profiel() !== null) return true;
  try {
    await auth.laadProfiel();
    return true;
  } catch {
    return false;
  }
}

/** Alleen de applicatiebeheerder: VvE's opvoeren en beheerders uitrusten. */
export const vereistApplicatiebeheerder: CanActivateFn = async (): Promise<boolean | UrlTree> => {
  const auth = inject(AuthService);
  const router = inject(Router);
  if (!(await metProfiel(auth))) return router.createUrlTree(['/inloggen']);
  if (auth.profiel()?.isApplicatiebeheerder === true) return true;
  return router.createUrlTree([startRoute(auth.profiel())]);
};

/**
 * Laat door wie in een VvE de gevraagde soort rol heeft, en zorgt dat díé VvE
 * actief is op de sessie vóór het scherm laadt. Zo hoeft geen enkel scherm
 * zelf aan de actieve VvE te denken — dat vergeten was precies waarom het
 * portaal nooit gegevens toonde.
 *
 * Een `?vve=`-parameter wint van de huidige keuze (de VvE-wisselaar en
 * gedeelde links gebruiken hem); anders blijft de huidige VvE staan als die
 * past, en wordt anders de eerste passende gekozen.
 */
function vereistRolIn(eis?: 'bestuur' | 'portaal'): CanActivateFn {
  return async (route): Promise<boolean | UrlTree> => {
    const auth = inject(AuthService);
    const router = inject(Router);
    if (!(await metProfiel(auth))) return router.createUrlTree(['/inloggen']);
    const profiel = auth.profiel();
    const vves = vvesMetRollen(profiel?.vves ?? []);
    const voorkeur = route.queryParamMap.get('vve') ?? auth.actieveVveId();
    const doel = kiesVve(vves, voorkeur, eis);
    if (doel === null) return router.createUrlTree([startRoute(profiel)]);
    try {
      await auth.kiesActieveVve(doel.vveId);
    } catch {
      // De server weigert de VvE (rol net beëindigd?): opnieuw beginnen met
      // een vers profiel in plaats van een scherm vol 403's.
      await metProfiel(auth);
      return router.createUrlTree([startRoute(auth.profiel())]);
    }
    return true;
  };
}

/** Beheerschermen van een VvE: alleen voor bestuursrollen. */
export const vereistBestuursrol = vereistRolIn('bestuur');

/** Het eigenaarsportaal: alleen voor eigenaren en bewoners. */
export const vereistPortaalrol = vereistRolIn('portaal');
/** Elke rol in een VvE: bestuur, eigenaar of bewoner (bijv. de documenten). */
export const vereistVveRol = vereistRolIn();

/**
 * De wortelroute: stuur iedereen naar het scherm dat bij zijn rol hoort, in
 * plaats van iedereen naar het portaal en dan maar zien.
 */
export const naarStartscherm: CanActivateFn = async (): Promise<UrlTree> => {
  const auth = inject(AuthService);
  const router = inject(Router);
  if (!auth.ingelogd()) return router.createUrlTree(['/inloggen']);
  if (auth.mfaVereist()) return router.createUrlTree(['/mfa']);
  if (!(await metProfiel(auth))) return router.createUrlTree(['/inloggen']);
  return router.createUrlTree([startRoute(auth.profiel())]);
};
