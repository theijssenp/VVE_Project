/**
 * Documenten — de VvE-map (M3), met de vergaderstukken vooraan.
 *
 * Eén scherm voor iedereen: de server levert alleen wat de opvrager mag zien
 * (AC3.2). Het bestuur ziet daarnaast per stuk voor wie het zichtbaar is, en
 * kan stukken toevoegen. Notulen en agenda's staan onder "Vergaderingen";
 * zolang er geen vergadermodule is (M11), is dit de plek voor verslagen.
 */
import { ChangeDetectorRef, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

import { AuthService } from '../kern/auth.service.js';
import type { ApiFout } from '../kern/fout.js';
import { kiesVve, vvesMetRollen } from '../kern/start-route.js';
import { DialoogComponent } from '../ui/dialoog.component.js';
import { FoutMeldingComponent } from '../ui/fout-melding.component.js';
import { IcoonComponent } from '../ui/icoon.component.js';
import { datum } from '../ui/opmaak.js';
import {
  CATEGORIEEN,
  categorieLabel,
  type Document,
  DocumentenService,
  GROEPEN,
  grootte,
  jaarUitNaam,
  titelUitNaam,
  type Zichtbaarheid,
  ZICHTBAARHEDEN,
  zichtbaarheidLabel,
} from './documenten.service.js';

const MAX_BYTES = 25 * 1024 * 1024;
const TOEGESTAAN = '.pdf,.jpg,.jpeg,.png,.docx,.xlsx';

interface Formulier {
  titel: string;
  categorie: string;
  jaar: number | null;
  zichtbaarheid: Zichtbaarheid;
}

@Component({
  selector: 'vve-documenten',
  standalone: true,
  imports: [FormsModule, DialoogComponent, FoutMeldingComponent, IcoonComponent],
  template: `
    <div class="pagina">
      <div class="pagina-kop">
        <div>
          <h1>Documenten</h1>
          <p class="zacht">Notulen, agenda's, reglementen en jaarstukken van de VvE.</p>
        </div>
        @if (bestuur()) {
          <button type="button" class="knop" (click)="openUpload()">
            <vve-icoon naam="plus" [maat]="18" /> Document toevoegen
          </button>
        }
      </div>

      <vve-fout [fout]="fout()" />

      @if (documenten(); as alle) {
        <div class="filterbalk">
          <div class="chips" role="tablist" aria-label="Soort document">
            <button
              type="button"
              role="tab"
              class="chip"
              [attr.aria-selected]="groep() === 'alles'"
              (click)="groep.set('alles')"
            >
              Alles <span class="zacht">{{ alle.length }}</span>
            </button>
            @for (g of groepen; track g.sleutel) {
              <button
                type="button"
                role="tab"
                class="chip"
                [attr.aria-selected]="groep() === g.sleutel"
                (click)="groep.set(g.sleutel)"
              >
                {{ g.label }} <span class="zacht">{{ aantal(g.sleutel) }}</span>
              </button>
            }
          </div>
          <input
            class="invoer zoek"
            type="search"
            placeholder="Zoeken op titel"
            aria-label="Zoeken op titel"
            [ngModel]="zoek()"
            (ngModelChange)="zoek.set($event)"
          />
        </div>

        @for (blok of perJaar(); track blok.jaar) {
          <section class="sectie">
            <h2>{{ blok.jaar ?? 'Zonder jaar' }}</h2>
            <div class="kaart">
              <ul class="lijst">
                @for (d of blok.documenten; track d.documentId) {
                  <li class="regel">
                    <span class="document">
                      <span class="tegel-icoon"><vve-icoon naam="document" /></span>
                      <span>
                        <strong>{{ d.titel }}</strong>
                        <span class="zacht klein" style="display: block">
                          {{ categorieLabel(d.categorie) }} · {{ soort(d) }} ·
                          {{ grootte(d.grootteBytes) }} · toegevoegd {{ datum(d.geuploadOp) }}
                        </span>
                        @if (bestuur() && d.zichtbaarheid !== 'alle_leden') {
                          <span class="badge" style="margin-top: 4px">{{
                            zichtbaarheidLabel(d.zichtbaarheid)
                          }}</span>
                        }
                      </span>
                    </span>
                    <span class="knoppen-rij">
                      <button
                        type="button"
                        class="knop knop-tweede knop-klein"
                        [disabled]="bezigMet() === d.documentId"
                        (click)="open(d)"
                      >
                        {{ bezigMet() === d.documentId ? 'Laden…' : 'Openen' }}
                      </button>
                      @if (beheerder()) {
                        <button
                          type="button"
                          class="knop knop-tekst knop-klein"
                          [attr.aria-label]="'Verwijder ' + d.titel"
                          (click)="vraagVerwijderen(d)"
                        >
                          Verwijderen
                        </button>
                      }
                    </span>
                  </li>
                }
              </ul>
            </div>
          </section>
        } @empty {
          <div class="kaart sectie">
            <p class="zacht" style="margin: 0">
              @if (alle.length === 0) {
                Er staan nog geen documenten klaar.
                @if (bestuur()) {
                  Begin met de notulen van de laatste vergadering.
                }
              } @else {
                Niets gevonden met deze keuze.
              }
            </p>
          </div>
        }
      } @else if (!fout()) {
        <p class="zacht" role="status">Gegevens worden geladen…</p>
      }
    </div>

    <vve-dialoog
      titel="Document verwijderen"
      [open]="teVerwijderen() !== null"
      (sluiten)="teVerwijderen.set(null)"
    >
      @if (teVerwijderen(); as d) {
        <vve-fout [fout]="dialoogFout()" />
        <p>
          U verwijdert <strong>{{ d.titel }}</strong> ({{ d.origineleNaam
          }}{{ d.versie > 1 ? ', met alle ' + d.versie + ' versies' : '' }}).
        </p>
        <div class="melding melding-let-op">
          <p>
            Het bestand verdwijnt voor iedereen en kan niet worden teruggehaald. In het logboek
            blijft staan wat er is verwijderd en door wie.
          </p>
        </div>
        <div class="knoppen">
          <button type="button" class="knop knop-tweede" (click)="teVerwijderen.set(null)">
            Annuleren
          </button>
          <button type="button" class="knop knop-gevaar" [disabled]="bezig()" (click)="verwijder()">
            Verwijderen
          </button>
        </div>
      }
    </vve-dialoog>

    <vve-dialoog titel="Document toevoegen" [open]="uploadOpen()" (sluiten)="uploadOpen.set(false)">
      <vve-fout [fout]="dialoogFout()" />
      <form class="formulier" (ngSubmit)="upload()">
        <div class="veld">
          <label for="bestand">Bestand</label>
          <input
            id="bestand"
            class="invoer"
            type="file"
            [accept]="toegestaan"
            required
            (change)="kiesBestand($event)"
          />
          <span class="hulp">PDF, foto (JPG/PNG), Word of Excel; maximaal 25 MB.</span>
        </div>
        <div class="veld">
          <label for="titel">Titel</label>
          <input
            id="titel"
            class="invoer"
            name="titel"
            required
            placeholder="bijv. Notulen ALV 18 april 2024"
            [(ngModel)]="formulier.titel"
          />
        </div>
        <div class="formulier-raster">
          <div class="veld">
            <label for="categorie">Soort</label>
            <select
              id="categorie"
              class="invoer"
              name="categorie"
              [(ngModel)]="formulier.categorie"
            >
              @for (c of categorieen; track c.waarde) {
                <option [value]="c.waarde">{{ c.label }}</option>
              }
            </select>
          </div>
          <div class="veld">
            <label for="jaar">Jaar</label>
            <input
              id="jaar"
              class="invoer"
              type="number"
              inputmode="numeric"
              min="1900"
              max="2999"
              name="jaar"
              [(ngModel)]="formulier.jaar"
            />
          </div>
        </div>
        <fieldset class="groep">
          <legend>Wie mag het zien?</legend>
          @for (z of zichtbaarheden; track z.waarde) {
            <label class="keuze">
              <input
                type="radio"
                name="zichtbaarheid"
                [value]="z.waarde"
                [(ngModel)]="formulier.zichtbaarheid"
              />
              <span>
                <strong>{{ z.label }}</strong
                ><br />
                <span class="zacht klein">{{ z.uitleg }}</span>
              </span>
            </label>
          }
        </fieldset>
        <div class="knoppen">
          <button type="button" class="knop knop-tweede" (click)="uploadOpen.set(false)">
            Annuleren
          </button>
          <button type="submit" class="knop" [disabled]="bezig() || bestand === null">
            {{ bezig() ? 'Bezig met uploaden…' : 'Toevoegen' }}
          </button>
        </div>
      </form>
    </vve-dialoog>
  `,
})
export class DocumentenPage {
  readonly #auth = inject(AuthService);
  readonly #dienst = inject(DocumentenService);
  readonly #cd = inject(ChangeDetectorRef);

  readonly documenten = signal<Document[] | null>(null);
  readonly groep = signal<string>('alles');
  readonly zoek = signal('');
  readonly fout = signal<ApiFout | null>(null);
  readonly dialoogFout = signal<ApiFout | null>(null);
  readonly uploadOpen = signal(false);
  readonly bezig = signal(false);
  readonly bezigMet = signal<string | null>(null);
  readonly teVerwijderen = signal<Document | null>(null);

  readonly bestuur = computed(
    () =>
      kiesVve(vvesMetRollen(this.#auth.profiel()?.vves ?? []), this.#auth.actieveVveId())
        ?.bestuur === true,
  );

  /** Verwijderen mag alleen de beheerder (de server toetst dat ook). */
  readonly beheerder = computed(
    () =>
      kiesVve(
        vvesMetRollen(this.#auth.profiel()?.vves ?? []),
        this.#auth.actieveVveId(),
      )?.rollen.includes('beheerder') === true,
  );

  readonly groepen = GROEPEN;
  readonly categorieen = CATEGORIEEN;
  readonly zichtbaarheden = ZICHTBAARHEDEN;
  readonly toegestaan = TOEGESTAAN;
  readonly categorieLabel = categorieLabel;
  readonly zichtbaarheidLabel = zichtbaarheidLabel;
  readonly grootte = grootte;
  readonly datum = datum;

  bestand: File | null = null;
  formulier: Formulier = this.#leeg();

  readonly zichtbaar = computed(() => {
    const g = GROEPEN.find((x) => x.sleutel === this.groep());
    const zoek = this.zoek().trim().toLowerCase();
    return (this.documenten() ?? []).filter(
      (d) =>
        (g === undefined || g.categorieen.includes(d.categorie)) &&
        (zoek === '' || d.titel.toLowerCase().includes(zoek)),
    );
  });

  /** Nieuwste jaar bovenaan; binnen een jaar het laatst toegevoegde eerst. */
  readonly perJaar = computed(() => {
    const blokken = new Map<number | null, Document[]>();
    for (const d of this.zichtbaar()) {
      const lijst = blokken.get(d.jaar) ?? [];
      lijst.push(d);
      blokken.set(d.jaar, lijst);
    }
    return [...blokken.entries()]
      .sort(([a], [b]) => (b ?? -1) - (a ?? -1))
      .map(([jaar, documenten]) => ({
        jaar,
        documenten: documenten.sort((x, y) => y.geuploadOp.localeCompare(x.geuploadOp)),
      }));
  });

  constructor() {
    void this.#laad();
  }

  async #laad(): Promise<void> {
    try {
      const lijst = await this.#dienst.lijst();
      this.documenten.set(lijst);
      // Begin bij de vergaderstukken als die er zijn: daar komen de meesten voor.
      if (this.groep() === 'alles' && this.aantal('vergaderingen') > 0) {
        this.groep.set('vergaderingen');
      }
    } catch (e: unknown) {
      this.fout.set(e as ApiFout);
    }
  }

  aantal(sleutel: string): number {
    const g = GROEPEN.find((x) => x.sleutel === sleutel);
    return (this.documenten() ?? []).filter((d) => g?.categorieen.includes(d.categorie)).length;
  }

  soort(d: Document): string {
    if (d.mimeType === 'application/pdf') return 'PDF';
    if (d.mimeType.startsWith('image/')) return 'afbeelding';
    if (d.mimeType.includes('wordprocessing')) return 'Word';
    if (d.mimeType.includes('spreadsheet')) return 'Excel';
    return 'bestand';
  }

  async open(d: Document): Promise<void> {
    // PDF en foto's in een nieuw tabblad; dat tabblad moet vóór de await open,
    // anders houdt de pop-upblokker het tegen. Word en Excel: downloaden.
    const inTabblad = d.mimeType === 'application/pdf' || d.mimeType.startsWith('image/');
    const tabblad = inTabblad ? window.open('', '_blank') : null;
    this.bezigMet.set(d.documentId);
    try {
      const url = URL.createObjectURL(await this.#dienst.bestand(d.documentId));
      if (tabblad !== null) {
        tabblad.location.href = url;
      } else {
        const a = document.createElement('a');
        a.href = url;
        a.download = d.origineleNaam;
        a.click();
      }
      setTimeout(() => {
        URL.revokeObjectURL(url);
      }, 60_000);
    } catch (e: unknown) {
      tabblad?.close();
      this.fout.set(e as ApiFout);
    } finally {
      this.bezigMet.set(null);
    }
  }

  vraagVerwijderen(d: Document): void {
    this.dialoogFout.set(null);
    this.teVerwijderen.set(d);
  }

  async verwijder(): Promise<void> {
    const d = this.teVerwijderen();
    if (d === null) return;
    this.bezig.set(true);
    try {
      await this.#dienst.verwijder(d.documentId);
      this.teVerwijderen.set(null);
      await this.#laad();
    } catch (e: unknown) {
      this.dialoogFout.set(e as ApiFout);
    } finally {
      this.bezig.set(false);
    }
  }

  openUpload(): void {
    this.bestand = null;
    this.formulier = this.#leeg();
    this.dialoogFout.set(null);
    this.uploadOpen.set(true);
    this.#cd.markForCheck();
  }

  kiesBestand(gebeurtenis: Event): void {
    const bestand = (gebeurtenis.target as HTMLInputElement).files?.[0] ?? null;
    this.bestand = bestand;
    this.dialoogFout.set(null);
    if (bestand === null) return;
    if (bestand.size > MAX_BYTES) {
      this.bestand = null;
      this.dialoogFout.set({
        code: 'te_groot',
        melding: 'Dit bestand is groter dan 25 MB.',
        referentie: null,
        status: 400,
      });
      return;
    }
    if (this.formulier.titel.trim() === '') this.formulier.titel = titelUitNaam(bestand.name);
    this.formulier.jaar = jaarUitNaam(bestand.name) ?? this.formulier.jaar;
    if (/notul|verslag/i.test(bestand.name)) this.formulier.categorie = 'notulen';
    else if (/agenda|uitnodig|oproep/i.test(bestand.name)) this.formulier.categorie = 'agenda_alv';
  }

  async upload(): Promise<void> {
    if (this.bestand === null) return;
    this.bezig.set(true);
    this.dialoogFout.set(null);
    try {
      const bytes = await alsBase64(this.bestand);
      await this.#dienst.upload({
        bestand: { bytes, origineleNaam: this.bestand.name },
        categorie: this.formulier.categorie,
        titel: this.formulier.titel.trim(),
        zichtbaarheid: this.formulier.zichtbaarheid,
        ...(this.formulier.jaar !== null ? { jaar: this.formulier.jaar } : {}),
      });
      this.uploadOpen.set(false);
      await this.#laad();
    } catch (e: unknown) {
      this.dialoogFout.set(e as ApiFout);
    } finally {
      this.bezig.set(false);
    }
  }

  #leeg(): Formulier {
    return {
      titel: '',
      categorie: 'notulen',
      jaar: new Date().getFullYear(),
      zichtbaarheid: 'alle_leden',
    };
  }
}

function alsBase64(bestand: File): Promise<string> {
  return new Promise((klaar, mis) => {
    const lezer = new FileReader();
    lezer.onload = () => {
      const tekst = typeof lezer.result === 'string' ? lezer.result : '';
      klaar(tekst.slice(tekst.indexOf(',') + 1));
    };
    lezer.onerror = () => {
      mis(lezer.error ?? new Error('Bestand kon niet worden gelezen.'));
    };
    lezer.readAsDataURL(bestand);
  });
}
