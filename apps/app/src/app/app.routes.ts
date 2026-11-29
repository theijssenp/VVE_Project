/**
 * Routering. Losse schermen (inloggen, MFA, registratie) staan buiten de
 * schil; alles na het inloggen staat erin, met dezelfde navigatie overal.
 * Welke rol waar mag, staat in `kern/start-route.ts`.
 */
import type { Routes } from '@angular/router';

import {
  naarStartscherm,
  vereistApplicatiebeheerder,
  vereistBestuursrol,
  vereistPortaalrol,
  vereistVveRol,
  vereistSessie,
} from './kern/auth.guard.js';

export const routes: Routes = [
  // Geen vaste redirect: waar iemand begint hangt af van zijn rol.
  { path: '', pathMatch: 'full', canActivate: [naarStartscherm], children: [] },
  {
    path: 'inloggen',
    title: 'Inloggen',
    loadComponent: () => import('./inloggen/inloggen.page.js').then((m) => m.InloggenPage),
  },
  {
    path: 'mfa',
    title: 'Tweede factor',
    loadComponent: () => import('./inloggen/mfa.page.js').then((m) => m.MfaPage),
  },
  {
    // Registratie via de uitnodigingslink (V04): publiek, het token in de
    // query is de autorisatie; er is nog geen sessie.
    path: 'registratie',
    title: 'Account instellen',
    loadComponent: () => import('./registratie/registratie.page.js').then((m) => m.RegistratiePage),
  },
  {
    path: '',
    canActivate: [vereistSessie],
    loadComponent: () => import('./schil/schil.component.js').then((m) => m.SchilComponent),
    children: [
      {
        path: 'portaal',
        title: 'Overzicht',
        canActivate: [vereistPortaalrol],
        loadComponent: () => import('./portaal/portaal.page.js').then((m) => m.PortaalPage),
      },
      {
        path: 'vve',
        title: 'VvE-overzicht',
        canActivate: [vereistBestuursrol],
        loadComponent: () => import('./vve/vve-overzicht.page.js').then((m) => m.VveOverzichtPage),
      },
      {
        path: 'vve/eenheden',
        title: 'Wooneenheden',
        canActivate: [vereistBestuursrol],
        loadComponent: () => import('./vve/eenheden.page.js').then((m) => m.EenhedenPage),
      },
      {
        path: 'vve/bijdragen',
        title: 'Bijdragen',
        canActivate: [vereistBestuursrol],
        loadComponent: () => import('./financien/bijdragen.page.js').then((m) => m.BijdragenPage),
      },
      {
        path: 'vve/bijdragen/:id',
        title: 'Bijdragen vaststellen',
        canActivate: [vereistBestuursrol],
        loadComponent: () =>
          import('./financien/bijdrageschema.page.js').then((m) => m.BijdrageschemaPage),
      },
      {
        // Iedereen met een rol in de VvE; de server filtert wat zichtbaar is.
        path: 'documenten',
        title: 'Documenten',
        canActivate: [vereistVveRol],
        loadComponent: () =>
          import('./documenten/documenten.page.js').then((m) => m.DocumentenPage),
      },
      {
        // Voor elke rol: eigen gegevens, tweede factor, apparaten.
        path: 'account',
        title: 'Mijn account',
        loadComponent: () => import('./account/account.page.js').then((m) => m.AccountPage),
      },
      // Oude adressen blijven werken (bladwijzers, eerder gedeelde links).
      { path: 'beveiliging', redirectTo: 'account' },
      {
        // Alleen de applicatiebeheerder: VvE's opvoeren (AC1.1) en
        // beheerderswachtwoorden uitreiken (AC1.3).
        path: 'beheer',
        title: "Alle VvE's",
        canActivate: [vereistApplicatiebeheerder],
        loadComponent: () => import('./beheer/beheer.page.js').then((m) => m.BeheerPage),
      },
      {
        path: 'beheer/nieuw',
        title: 'Nieuwe VvE',
        canActivate: [vereistApplicatiebeheerder],
        loadComponent: () => import('./beheer/nieuwe-vve.page.js').then((m) => m.NieuweVvePage),
      },
    ],
  },
  { path: '**', redirectTo: '' },
];
