/**
 * Clientkant van de VvE-stukken (M3 · AC3.1–AC3.3).
 *
 * De server bepaalt wat iemand ziet (AC3.2) en welk type een bestand écht is
 * (AC3.1, magic bytes). Bestanden gaan als base64 in JSON heen en terug; de
 * client maakt er bij openen een Blob van, zodat er geen download-URL met
 * token in de adresbalk of de geschiedenis belandt.
 */
import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { API_BASIS } from '../kern/tokens.js';

export type Zichtbaarheid = 'alle_leden' | 'bewoners' | 'bestuur' | 'alleen_beheerder';

export interface Document {
  readonly documentId: string;
  readonly categorie: string;
  readonly titel: string;
  readonly zichtbaarheid: Zichtbaarheid;
  readonly origineleNaam: string;
  readonly mimeType: string;
  readonly grootteBytes: number;
  readonly jaar: number | null;
  readonly tags: readonly string[];
  readonly versie: number;
  readonly vervallen: boolean;
  readonly geuploadOp: string;
}

export interface DocumentInvoer {
  bestand: { bytes: string; origineleNaam: string };
  categorie: string;
  titel: string;
  zichtbaarheid: Zichtbaarheid;
  jaar?: number;
}

/** Groepen zoals een eigenaar ze zoekt, niet zoals de boekhouding ze indeelt. */
export const GROEPEN: readonly {
  sleutel: string;
  label: string;
  categorieen: readonly string[];
}[] = [
  { sleutel: 'vergaderingen', label: 'Vergaderingen', categorieen: ['agenda_alv', 'notulen'] },
  {
    sleutel: 'reglementen',
    label: 'Akte en reglementen',
    categorieen: [
      'splitsingsakte',
      'splitsingstekening',
      'modelreglement',
      'huishoudelijk_reglement',
    ],
  },
  {
    sleutel: 'financieel',
    label: 'Financieel',
    categorieen: ['jaarrekening', 'begroting', 'mjop', 'verzekeringspolis'],
  },
  {
    sleutel: 'overig',
    label: 'Overig',
    categorieen: [
      'contract',
      'offerte',
      'factuur',
      'correspondentie',
      'bouwkundig_rapport',
      'energielabel',
      'overig',
    ],
  },
];

export const CATEGORIEEN: readonly { waarde: string; label: string }[] = [
  { waarde: 'notulen', label: 'Notulen' },
  { waarde: 'agenda_alv', label: 'Agenda ALV' },
  { waarde: 'jaarrekening', label: 'Jaarrekening' },
  { waarde: 'begroting', label: 'Begroting' },
  { waarde: 'mjop', label: 'Meerjarenonderhoudsplan' },
  { waarde: 'huishoudelijk_reglement', label: 'Huishoudelijk reglement' },
  { waarde: 'modelreglement', label: 'Modelreglement' },
  { waarde: 'splitsingsakte', label: 'Splitsingsakte' },
  { waarde: 'splitsingstekening', label: 'Splitsingstekening' },
  { waarde: 'verzekeringspolis', label: 'Verzekeringspolis' },
  { waarde: 'contract', label: 'Contract' },
  { waarde: 'offerte', label: 'Offerte' },
  { waarde: 'factuur', label: 'Factuur' },
  { waarde: 'correspondentie', label: 'Correspondentie' },
  { waarde: 'bouwkundig_rapport', label: 'Bouwkundig rapport' },
  { waarde: 'energielabel', label: 'Energielabel' },
  { waarde: 'overig', label: 'Overig' },
];

export const ZICHTBAARHEDEN: readonly { waarde: Zichtbaarheid; label: string; uitleg: string }[] = [
  {
    waarde: 'alle_leden',
    label: 'Alle eigenaren',
    uitleg: 'Notulen, agenda, jaarstukken, reglementen.',
  },
  {
    waarde: 'bewoners',
    label: 'Ook huurders',
    uitleg: 'Alleen huisregels en praktische informatie.',
  },
  { waarde: 'bestuur', label: 'Alleen bestuur', uitleg: 'Contracten, offertes, concepten.' },
  { waarde: 'alleen_beheerder', label: 'Alleen beheerder', uitleg: 'Vertrouwelijke stukken.' },
];

export function categorieLabel(c: string): string {
  return CATEGORIEEN.find((x) => x.waarde === c)?.label ?? c;
}

export function zichtbaarheidLabel(z: string): string {
  return ZICHTBAARHEDEN.find((x) => x.waarde === z)?.label ?? z;
}

/** 1536 → "2 kB"; 2_500_000 → "2,4 MB". */
export function grootte(bytes: number): string {
  if (bytes < 1024 * 1024) return `${String(Math.max(1, Math.round(bytes / 1024)))} kB`;
  return `${(bytes / 1024 / 1024).toFixed(1).replace('.', ',')} MB`;
}

/** Een titel uit een bestandsnaam: "notulen_alv-2024.pdf" → "notulen alv 2024". */
export function titelUitNaam(naam: string): string {
  return naam
    .replace(/\.[a-z0-9]{2,5}$/i, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Een jaartal uit een bestandsnaam (1990–2099), anders null. */
export function jaarUitNaam(naam: string): number | null {
  const m = /(?:^|\D)((?:19|20)\d{2})(?:\D|$)/.exec(naam);
  return m?.[1] === undefined ? null : Number(m[1]);
}

@Injectable({ providedIn: 'root' })
export class DocumentenService {
  readonly #http = inject(HttpClient);
  readonly #basis = inject(API_BASIS);

  async lijst(): Promise<Document[]> {
    const uit = await firstValueFrom(
      this.#http.get<{ documenten: Document[] }>(`${this.#basis}/documenten`),
    );
    return uit.documenten;
  }

  upload(invoer: DocumentInvoer): Promise<unknown> {
    return firstValueFrom(this.#http.post(`${this.#basis}/documenten`, invoer));
  }

  /** Alleen de beheerder; verwijdert ook alle eerdere versies. */
  verwijder(id: string): Promise<{ aantalVersies: number }> {
    return firstValueFrom(
      this.#http.delete<{ aantalVersies: number }>(`${this.#basis}/documenten/${id}`),
    );
  }

  async bestand(id: string): Promise<Blob> {
    const uit = await firstValueFrom(
      this.#http.get<{ inhoud: string; origineleNaam: string; mimeType: string }>(
        `${this.#basis}/documenten/${id}/download`,
      ),
    );
    const bytes = Uint8Array.from(atob(uit.inhoud), (c) => c.charCodeAt(0));
    return new Blob([bytes], { type: uit.mimeType });
  }
}
