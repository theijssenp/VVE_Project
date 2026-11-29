/**
 * Clientkant van de bijdrageschema's (M5 · AC5.1–AC5.5).
 *
 * Alle bedragen zijn eurocenten en, in de regels, jaarbedragen: de server
 * deelt ze bij het maken van de nota's over de perioden (grootste-rest, dus
 * de restcenten vallen in de eerste maanden). De client rekent alleen om voor
 * de weergave per periode en verandert nooit iets aan wat de server opslaat.
 */
import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { API_BASIS } from '../kern/tokens.js';

export type Methode = 'vast_bedrag' | 'uit_begroting' | 'vierkante_meters';
export type Periodiciteit = 'maand' | 'kwartaal' | 'jaar';

export interface Boekjaar {
  readonly id: string;
  readonly jaar: number;
  readonly startDatum: string;
  readonly eindDatum: string;
  readonly status: 'concept' | 'open' | 'afgesloten';
}

export interface SchemaSamenvatting {
  readonly id: string;
  readonly boekjaarId: string;
  readonly jaar: number;
  readonly methode: Methode;
  readonly periodiciteit: Periodiciteit;
  readonly ingangsdatum: string;
  readonly status: string;
  readonly aantalRegels: number;
  readonly jaarTotaalCent: number;
}

export interface EenheidVergelijking {
  readonly wooneenheidId: string;
  readonly code: string;
  readonly exploitatieCent: number | null;
  readonly reservefondsCent: number | null;
  readonly vorigJaarCent: number | null;
  readonly eigenaar: string | null;
}

export interface SchemaDetail {
  readonly schema: {
    readonly id: string;
    readonly boekjaarId: string;
    readonly methode: Methode;
    readonly periodiciteit: Periodiciteit;
    readonly ingangsdatum: string;
    readonly status: string;
  };
  readonly eenheden: readonly EenheidVergelijking[];
  readonly dekking: {
    readonly begrotingCenten: number;
    readonly bijdrageCenten: number;
    readonly dekkingsverschilCenten: number;
  } | null;
  readonly vorigSchemaId: string | null;
}

export interface NieuwSchema {
  boekjaarId: string;
  methode: Methode;
  periodiciteit: Periodiciteit;
  ingangsdatum: string;
}

export interface VastBedrag {
  wooneenheidId: string;
  exploitatieCent: number;
  reservefondsCent: number;
}

export const METHODEN: readonly { waarde: Methode; label: string; uitleg: string }[] = [
  {
    waarde: 'vast_bedrag',
    label: 'Vast bedrag per eenheid',
    uitleg: 'U vult zelf per eenheid het bedrag in, bijvoorbeeld € 110 per maand.',
  },
  {
    waarde: 'uit_begroting',
    label: 'Uit de begroting',
    uitleg: 'Berekend uit de vastgestelde begroting en de verdeelsleutels.',
  },
  {
    waarde: 'vierkante_meters',
    label: 'Naar vierkante meters',
    uitleg: 'Het begrotingstotaal verdeeld naar de oppervlakte van elke eenheid.',
  },
];

export const PERIODES: readonly { waarde: Periodiciteit; label: string; perioden: number }[] = [
  { waarde: 'maand', label: 'Per maand', perioden: 12 },
  { waarde: 'kwartaal', label: 'Per kwartaal', perioden: 4 },
  { waarde: 'jaar', label: 'Per jaar', perioden: 1 },
];

export function periodenVan(p: Periodiciteit): number {
  return PERIODES.find((x) => x.waarde === p)?.perioden ?? 12;
}

export function methodeLabel(m: string): string {
  return METHODEN.find((x) => x.waarde === m)?.label ?? m;
}

export function periodeLabel(p: string): string {
  return PERIODES.find((x) => x.waarde === p)?.label.toLowerCase() ?? p;
}

/** Wat één periode kost; zelfde verdeling als de server (restcenten vooraan). */
export function eerstePeriode(jaarCent: number, p: Periodiciteit): number {
  const n = periodenVan(p);
  return Math.floor(jaarCent / n) + (jaarCent % n > 0 ? 1 : 0);
}

@Injectable({ providedIn: 'root' })
export class BijdragenService {
  readonly #http = inject(HttpClient);
  readonly #basis = inject(API_BASIS);

  boekjaren(): Promise<Boekjaar[]> {
    return firstValueFrom(this.#http.get<Boekjaar[]>(`${this.#basis}/financieel/boekjaren`));
  }

  async lijst(): Promise<SchemaSamenvatting[]> {
    const uit = await firstValueFrom(
      this.#http.get<{ schemas: SchemaSamenvatting[] }>(`${this.#basis}/bijdrageschema`),
    );
    return uit.schemas;
  }

  detail(id: string): Promise<SchemaDetail> {
    return firstValueFrom(this.#http.get<SchemaDetail>(`${this.#basis}/bijdrageschema/${id}`));
  }

  maak(invoer: NieuwSchema): Promise<{ id: string }> {
    return firstValueFrom(this.#http.post<{ id: string }>(`${this.#basis}/bijdrageschema`, invoer));
  }

  zetVasteBedragen(id: string, regels: VastBedrag[]): Promise<unknown> {
    return firstValueFrom(
      this.#http.post(`${this.#basis}/bijdrageschema/${id}/vaste-bedragen`, { regels }),
    );
  }

  herbereken(id: string): Promise<unknown> {
    return firstValueFrom(this.#http.post(`${this.#basis}/bijdrageschema/${id}/herbereken`, {}));
  }

  vaststellen(id: string): Promise<{ aantalRegels: number; jaarTotaalCent: number }> {
    return firstValueFrom(
      this.#http.post<{ aantalRegels: number; jaarTotaalCent: number }>(
        `${this.#basis}/bijdrageschema/${id}/vaststellen`,
        {},
      ),
    );
  }

  verwijder(id: string): Promise<unknown> {
    return firstValueFrom(this.#http.delete(`${this.#basis}/bijdrageschema/${id}`));
  }
}
