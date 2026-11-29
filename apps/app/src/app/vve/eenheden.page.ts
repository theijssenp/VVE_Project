/**
 * Wooneenheden van de actieve VvE — blok V02 (M2 · AC2.1–2.3).
 *
 * Eén tabel (op de telefoon één kaart per eenheid) met breukdeel en
 * eigenaren, en per eenheid de knop om een eigenaar toegang te geven. De
 * formulieren staan in een dialoog, zodat de lijst niet onder een lang
 * formulier verdwijnt.
 *
 * De AC2.3-somcontrole staat bovenaan in gewone taal. Afwijkend is een
 * waarschuwing, geen blokkade: misschien zijn nog niet alle eenheden
 * ingevoerd. De actieve VvE regelt de routebewaking (`vereistBestuursrol`).
 */
import { ChangeDetectorRef, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

import type { ApiFout } from '../kern/fout.js';
import { DialoogComponent } from '../ui/dialoog.component.js';
import { FoutMeldingComponent } from '../ui/fout-melding.component.js';
import { GeheimComponent } from '../ui/geheim.component.js';
import { IcoonComponent } from '../ui/icoon.component.js';
import { zonderLeeg } from '../ui/opmaak.js';
import {
  type Eenheid,
  EenhedenService,
  type EenhedenOverzicht,
  type EenheidInvoer,
  type EigenaarAccountInvoer,
} from './eenheden.service.js';

const TYPEN = [
  { waarde: 'woning', label: 'Woning' },
  { waarde: 'parkeerplaats', label: 'Parkeerplaats' },
  { waarde: 'berging', label: 'Berging' },
  { waarde: 'bedrijfsruimte', label: 'Bedrijfsruimte' },
  { waarde: 'gemeenschappelijk', label: 'Gemeenschappelijk' },
];

interface EenheidFormulier {
  code: string;
  type: string;
  gebouwNaam: string;
  breukdeelTeller: number | null;
  breukdeelNoemer: number | null;
  oppervlakteM2: number | null;
}

function leegEenheid(): EenheidFormulier {
  return {
    code: '',
    type: 'woning',
    gebouwNaam: '',
    breukdeelTeller: null,
    breukdeelNoemer: null,
    oppervlakteM2: null,
  };
}

function leegEigenaar(): EigenaarAccountInvoer {
  return {
    email: '',
    achternaam: '',
    voornaam: '',
    wachtwoord: '',
    aandeelPromille: 1000,
    isPrimairContact: true,
  };
}

@Component({
  selector: 'vve-eenheden',
  standalone: true,
  imports: [FormsModule, DialoogComponent, FoutMeldingComponent, GeheimComponent, IcoonComponent],
  template: `
    <div class="pagina">
      <div class="pagina-kop">
        <div>
          <h1>Wooneenheden</h1>
          <p class="zacht">Eenheden, breukdelen en wie er eigenaar is.</p>
        </div>
        <button type="button" class="knop" (click)="openEenheid()">
          <vve-icoon naam="plus" [maat]="18" /> Eenheid toevoegen
        </button>
      </div>

      <vve-fout [fout]="fout()" />

      @if (uitgereikt(); as u) {
        <vve-geheim
          [titel]="'Toegang aangemaakt voor ' + u.code"
          [regels]="[
            { label: 'Gebruikersnaam', waarde: u.email },
            { label: 'Wachtwoord', waarde: u.wachtwoord },
          ]"
          (sluiten)="uitgereikt.set(null)"
        >
          <p>
            Geef dit persoonlijk door aan de eigenaar. Het wachtwoord wordt hierna niet meer
            getoond; kwijt is kwijt — dan maakt u opnieuw toegang aan.
          </p>
        </vve-geheim>
      }

      @if (overzicht(); as o) {
        @if (o.eenheden.length > 0) {
          @if (o.verschil === 0) {
            <div class="melding melding-goed" role="status">
              <p>De breukdelen zijn compleet: samen {{ o.somTeller }}/{{ o.noemer }}.</p>
            </div>
          } @else {
            <div class="melding melding-let-op" role="status">
              <p>
                <strong>De breukdelen tellen nog niet op.</strong> Ingevoerd: {{ o.somTeller }} van
                {{ o.noemer }} ({{
                  o.verschil > 0 ? o.verschil + ' te veel' : -o.verschil + ' te weinig'
                }}). Controleer of alle eenheden uit de splitsingsakte zijn ingevoerd. U kunt gewoon
                doorwerken.
              </p>
            </div>
          }
        }

        <div class="tabel-houder">
          <table class="tabel">
            <thead>
              <tr>
                <th scope="col">Eenheid</th>
                <th scope="col">Breukdeel</th>
                <th scope="col">Oppervlakte</th>
                <th scope="col">Eigenaren</th>
                <th scope="col"><span class="visueel-verborgen">Acties</span></th>
              </tr>
            </thead>
            <tbody>
              @for (e of o.eenheden; track e.id) {
                <tr>
                  <td class="hoofd">
                    {{ e.code }}
                    <div class="zacht klein" style="font-weight: 400">
                      {{ typeLabel(e.type) }}{{ e.gebouwNaam ? ' · ' + e.gebouwNaam : '' }}
                    </div>
                  </td>
                  <td data-label="Breukdeel">
                    <span
                      >{{ e.breukdeelTeller }}/{{ e.breukdeelNoemer }}
                      <span class="zacht klein"
                        >· {{ e.stemmen }} {{ e.stemmen === 1 ? 'stem' : 'stemmen' }}</span
                      ></span
                    >
                  </td>
                  <td data-label="Oppervlakte">
                    {{ e.oppervlakteM2 !== null ? e.oppervlakteM2 + ' m²' : '—' }}
                  </td>
                  <td data-label="Eigenaren">
                    <span>
                      @for (a of e.eigenaren; track a.persoonId) {
                        <div>
                          {{ a.naam }}
                          @if (a.aandeelPromille !== 1000) {
                            <span class="zacht klein">({{ a.aandeelPromille / 10 }}%)</span>
                          }
                          @if (a.isPrimairContact) {
                            <span class="badge" style="margin-left: 4px">ontvangt nota's</span>
                          }
                        </div>
                      } @empty {
                        <span class="badge badge-let-op">Nog geen eigenaar</span>
                      }
                    </span>
                  </td>
                  <td class="acties rechts">
                    <button
                      type="button"
                      class="knop knop-tweede knop-klein"
                      (click)="openEigenaar(e)"
                    >
                      <vve-icoon naam="plus" [maat]="16" /> Eigenaar
                    </button>
                  </td>
                </tr>
              } @empty {
                <tr>
                  <td colspan="5" class="leeg">
                    Nog geen eenheden. Begin met "Eenheid toevoegen" en neem de gegevens over uit de
                    splitsingsakte.
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      } @else if (!fout()) {
        <p class="zacht" role="status">Gegevens worden geladen…</p>
      }
    </div>

    <!-- Nieuwe eenheid -->
    <vve-dialoog
      titel="Eenheid toevoegen"
      [open]="eenheidOpen()"
      (sluiten)="eenheidOpen.set(false)"
    >
      <vve-fout [fout]="dialoogFout()" />
      <form class="formulier" (ngSubmit)="maakEenheid()">
        <div class="formulier-raster">
          <div class="veld">
            <label for="code">Code</label>
            <input
              id="code"
              class="invoer"
              name="code"
              required
              placeholder="bijv. A-12"
              [(ngModel)]="eenheid.code"
            />
          </div>
          <div class="veld">
            <label for="type">Soort</label>
            <select id="type" class="invoer" name="type" [(ngModel)]="eenheid.type">
              @for (t of typen; track t.waarde) {
                <option [value]="t.waarde">{{ t.label }}</option>
              }
            </select>
          </div>
        </div>
        <div class="veld">
          <label for="gebouw">Gebouw of blok <span class="zacht">(optioneel)</span></label>
          <input id="gebouw" class="invoer" name="gebouw" [(ngModel)]="eenheid.gebouwNaam" />
        </div>
        <fieldset class="groep">
          <legend>Breukdeel</legend>
          <p class="zacht klein" style="margin: -8px 0 0">
            Het aandeel van deze eenheid in de gemeenschap, zoals in de splitsingsakte. Bepaalt het
            deel van de kosten en het aantal stemmen.
          </p>
          <div class="formulier-raster">
            <div class="veld">
              <label for="teller">Teller</label>
              <input
                id="teller"
                class="invoer"
                type="number"
                min="0"
                inputmode="numeric"
                name="teller"
                required
                [(ngModel)]="eenheid.breukdeelTeller"
              />
            </div>
            <div class="veld">
              <label for="noemer">Noemer</label>
              <input
                id="noemer"
                class="invoer"
                type="number"
                min="1"
                inputmode="numeric"
                name="noemer"
                required
                [(ngModel)]="eenheid.breukdeelNoemer"
              />
              <span class="hulp">Meestal voor alle eenheden gelijk.</span>
            </div>
          </div>
        </fieldset>
        <div class="veld">
          <label for="opp">Oppervlakte in m² <span class="zacht">(optioneel)</span></label>
          <input
            id="opp"
            class="invoer"
            type="number"
            min="0"
            inputmode="decimal"
            name="opp"
            [(ngModel)]="eenheid.oppervlakteM2"
          />
        </div>
        <div class="knoppen">
          <button class="knop" type="submit" [disabled]="bezig()">Eenheid toevoegen</button>
          <button class="knop knop-tekst" type="button" (click)="eenheidOpen.set(false)">
            Annuleren
          </button>
        </div>
      </form>
    </vve-dialoog>

    <!-- Eigenaar toegang geven -->
    <vve-dialoog
      [titel]="'Eigenaar toevoegen aan ' + (eigenaarVoor()?.code ?? '')"
      [open]="eigenaarVoor() !== null"
      (sluiten)="eigenaarVoor.set(null)"
    >
      <p class="zacht klein">
        U maakt een account aan en geeft de inloggegevens zelf door. De eigenaar moet het wachtwoord
        bij de eerste keer inloggen wijzigen.
      </p>
      <vve-fout [fout]="dialoogFout()" />
      <form class="formulier" (ngSubmit)="geefToegang()">
        <div class="veld">
          <label for="e-email">E-mailadres</label>
          <input
            id="e-email"
            class="invoer"
            type="email"
            name="email"
            required
            autocomplete="off"
            [(ngModel)]="eigenaar.email"
          />
        </div>
        <div class="formulier-raster">
          <div class="veld">
            <label for="e-voornaam">Voornaam <span class="zacht">(optioneel)</span></label>
            <input
              id="e-voornaam"
              class="invoer"
              name="voornaam"
              autocomplete="off"
              [(ngModel)]="eigenaar.voornaam"
            />
          </div>
          <div class="veld">
            <label for="e-achternaam">Achternaam</label>
            <input
              id="e-achternaam"
              class="invoer"
              name="achternaam"
              required
              autocomplete="off"
              [(ngModel)]="eigenaar.achternaam"
            />
          </div>
        </div>
        <div class="veld">
          <label for="e-wachtwoord">Wachtwoord</label>
          <div class="invoer-met-knop">
            <input
              id="e-wachtwoord"
              class="invoer mono"
              name="wachtwoord"
              required
              autocomplete="off"
              [(ngModel)]="eigenaar.wachtwoord"
            />
            <button type="button" class="knop knop-tweede" (click)="nieuwVoorstel()">Nieuw</button>
          </div>
          <span class="hulp">Voorgesteld door de server; minimaal 12 tekens.</span>
        </div>
        <div class="veld">
          <label for="e-aandeel">Eigendomsdeel in deze eenheid (%)</label>
          <input
            id="e-aandeel"
            class="invoer"
            type="number"
            min="0.1"
            max="100"
            step="0.1"
            name="aandeel"
            [ngModel]="(eigenaar.aandeelPromille ?? 1000) / 10"
            (ngModelChange)="eigenaar.aandeelPromille = promille($event)"
          />
          <span class="hulp">100% als er één eigenaar is; bij twee gelijke eigenaren 50%.</span>
        </div>
        <label class="vinkje">
          <input type="checkbox" name="primair" [(ngModel)]="eigenaar.isPrimairContact" />
          Deze eigenaar ontvangt de nota's
        </label>
        <div class="knoppen">
          <button class="knop" type="submit" [disabled]="bezig()">Toegang aanmaken</button>
          <button class="knop knop-tekst" type="button" (click)="eigenaarVoor.set(null)">
            Annuleren
          </button>
        </div>
      </form>
    </vve-dialoog>
  `,
})
export class EenhedenPage {
  readonly #service = inject(EenhedenService);
  /**
   * Formuliervelden zijn gewone velden (voor ngModel). De app draait zoneless,
   * dus na een asynchrone toewijzing moet het scherm zelf om hertekening vragen.
   */
  readonly #cdr = inject(ChangeDetectorRef);

  readonly overzicht = signal<EenhedenOverzicht | null>(null);
  readonly fout = signal<ApiFout | null>(null);
  readonly dialoogFout = signal<ApiFout | null>(null);
  readonly bezig = signal(false);
  readonly typen = TYPEN;
  readonly noemerVve = computed(() => this.overzicht()?.noemer ?? null);

  readonly eenheidOpen = signal(false);
  eenheid = leegEenheid();

  /** Voor welke eenheid het eigenaarformulier open staat; `null` = dicht. */
  readonly eigenaarVoor = signal<Eenheid | null>(null);
  eigenaar = leegEigenaar();

  /**
   * De uitgereikte inloggegevens, om ze één keer te tonen. Alleen in het
   * geheugen van dit scherm: de server bewaart het wachtwoord als hash.
   */
  readonly uitgereikt = signal<{ code: string; email: string; wachtwoord: string } | null>(null);

  constructor() {
    void this.#laad();
  }

  typeLabel(type: string): string {
    return TYPEN.find((t) => t.waarde === type)?.label ?? type;
  }

  promille(procent: number | null): number {
    return procent === null ? 1000 : Math.round(procent * 10);
  }

  async #laad(): Promise<void> {
    try {
      this.overzicht.set(await this.#service.lijst());
      this.fout.set(null);
    } catch (e: unknown) {
      this.fout.set(e as ApiFout);
    }
  }

  openEenheid(): void {
    this.eenheid = { ...leegEenheid(), breukdeelNoemer: this.noemerVve() };
    this.dialoogFout.set(null);
    this.eenheidOpen.set(true);
  }

  async maakEenheid(): Promise<void> {
    if (this.eenheid.code.trim() === '') return;
    this.bezig.set(true);
    this.dialoogFout.set(null);
    try {
      await this.#service.maak(zonderLeeg(this.eenheid) as EenheidInvoer);
      this.eenheidOpen.set(false);
      await this.#laad();
    } catch (e: unknown) {
      this.dialoogFout.set(e as ApiFout);
    } finally {
      this.bezig.set(false);
    }
  }

  /**
   * Opent het formulier en haalt meteen een wachtwoordvoorstel op. Het voorstel
   * komt van de server: de CSPRNG en de sterkte-eisen staan daar (F12).
   */
  async openEigenaar(e: Eenheid): Promise<void> {
    this.eigenaar = leegEigenaar();
    // Al een primair contact? Dan is de volgende eigenaar dat standaard niet.
    this.eigenaar.isPrimairContact = !e.eigenaren.some((a) => a.isPrimairContact);
    this.dialoogFout.set(null);
    this.uitgereikt.set(null);
    this.eigenaarVoor.set(e);
    await this.nieuwVoorstel();
  }

  async nieuwVoorstel(): Promise<void> {
    try {
      this.eigenaar.wachtwoord = (await this.#service.wachtwoordVoorstel()).wachtwoord;
      this.#cdr.markForCheck();
    } catch (e: unknown) {
      this.dialoogFout.set(e as ApiFout);
    }
  }

  async geefToegang(): Promise<void> {
    const e = this.eigenaarVoor();
    const velden = this.eigenaar;
    if (e === null || velden.email.trim() === '' || velden.achternaam.trim() === '') return;
    this.bezig.set(true);
    this.dialoogFout.set(null);
    try {
      await this.#service.maakEigenaarAccount(e.id, zonderLeeg(velden) as EigenaarAccountInvoer);
      // Eerst vasthouden, dán het formulier sluiten: hierna is het wachtwoord
      // nergens meer op te vragen.
      this.uitgereikt.set({
        code: e.code,
        email: velden.email.trim(),
        wachtwoord: velden.wachtwoord,
      });
      this.eigenaarVoor.set(null);
      this.eigenaar = leegEigenaar();
      await this.#laad();
    } catch (err: unknown) {
      this.dialoogFout.set(err as ApiFout);
    } finally {
      this.bezig.set(false);
    }
  }
}
