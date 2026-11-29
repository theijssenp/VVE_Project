/**
 * Nieuwe VvE opvoeren, met de eerste beheerder erbij (AC1.1, AC1.3).
 *
 * Een VvE zonder beheerder kan niemand gebruiken, dus beide horen in één
 * handeling. Na opslaan blijft het uitgereikte wachtwoord één keer staan.
 */
import { ChangeDetectorRef, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';

import type { ApiFout } from '../kern/fout.js';
import { FoutMeldingComponent } from '../ui/fout-melding.component.js';
import { GeheimComponent } from '../ui/geheim.component.js';
import { MAANDEN, zonderLeeg } from '../ui/opmaak.js';
import { type BeheerderInvoer, VveBeheerService, type VveInvoer } from './vve.service.js';

function leegVve(): Required<Omit<VveInvoer, 'breukdeelNoemer'>> {
  return {
    naam: '',
    boekjaarStartmaand: 1,
    plaats: '',
    straat: '',
    huisnummer: '',
    postcode: '',
    kvkNummer: '',
    splitsingsdatum: '',
    modelreglement: '',
  };
}
function leegBeheerder(): Required<BeheerderInvoer> {
  return { email: '', voornaam: '', achternaam: '', wachtwoord: '' };
}

@Component({
  selector: 'vve-nieuwe-vve',
  standalone: true,
  imports: [FormsModule, RouterLink, FoutMeldingComponent, GeheimComponent],
  template: `
    <div class="pagina pagina-smal">
      <p><a routerLink="/beheer" class="klein">← Alle VvE's</a></p>
      <div class="pagina-kop">
        <h1>Nieuwe VvE</h1>
      </div>

      @if (uitgereikt(); as u) {
        <vve-geheim
          [titel]="u.vve + ' is aangemaakt — noteer de inloggegevens'"
          [regels]="[
            { label: 'Gebruikersnaam', waarde: u.email },
            { label: 'Wachtwoord', waarde: u.wachtwoord },
          ]"
          (sluiten)="uitgereikt.set(null)"
        >
          <p>
            Geef dit persoonlijk door aan de beheerder. Het wachtwoord is nergens meer op te vragen.
          </p>
        </vve-geheim>
        <div class="knoppen">
          <a class="knop" routerLink="/beheer">Naar alle VvE's</a>
          <button type="button" class="knop knop-tweede" (click)="uitgereikt.set(null)">
            Nog een VvE opvoeren
          </button>
        </div>
      } @else {
        <vve-fout [fout]="fout()" />
        <form class="formulier" (ngSubmit)="maak()">
          <section class="kaart formulier">
            <h2>De vereniging</h2>
            <div class="veld">
              <label for="naam">Naam van de VvE</label>
              <input id="naam" class="invoer" name="naam" required [(ngModel)]="vve.naam" />
            </div>
            <div class="formulier-raster">
              <div class="veld">
                <label for="straat">Straat</label>
                <input id="straat" class="invoer" name="straat" [(ngModel)]="vve.straat" />
              </div>
              <div class="veld">
                <label for="huisnummer">Huisnummer(s)</label>
                <input
                  id="huisnummer"
                  class="invoer"
                  name="huisnummer"
                  [(ngModel)]="vve.huisnummer"
                />
              </div>
              <div class="veld">
                <label for="postcode">Postcode</label>
                <input id="postcode" class="invoer" name="postcode" [(ngModel)]="vve.postcode" />
              </div>
              <div class="veld">
                <label for="plaats">Plaats</label>
                <input id="plaats" class="invoer" name="plaats" [(ngModel)]="vve.plaats" />
              </div>
              <div class="veld">
                <label for="kvk">KvK-nummer</label>
                <input
                  id="kvk"
                  class="invoer"
                  name="kvk"
                  inputmode="numeric"
                  [(ngModel)]="vve.kvkNummer"
                />
              </div>
              <div class="veld">
                <label for="splitsing">Datum splitsingsakte</label>
                <input
                  id="splitsing"
                  class="invoer"
                  type="date"
                  name="splitsing"
                  [(ngModel)]="vve.splitsingsdatum"
                />
              </div>
              <div class="veld">
                <label for="boekjaar">Boekjaar begint in</label>
                <select
                  id="boekjaar"
                  class="invoer"
                  name="boekjaar"
                  [(ngModel)]="vve.boekjaarStartmaand"
                >
                  @for (m of maanden; track $index) {
                    <option [ngValue]="$index + 1">{{ m }}</option>
                  }
                </select>
              </div>
              <div class="veld">
                <label for="reglement">Modelreglement</label>
                <select
                  id="reglement"
                  class="invoer"
                  name="reglement"
                  [(ngModel)]="vve.modelreglement"
                >
                  <option value="">Onbekend</option>
                  @for (r of modelreglementen(); track r) {
                    <option [value]="r">{{ r }}</option>
                  }
                </select>
              </div>
            </div>
          </section>

          <section class="kaart formulier">
            <div>
              <h2>Eerste beheerder</h2>
              <p class="zacht klein" style="margin: 0">
                Verplicht: een VvE zonder beheerder kan niemand gebruiken. U geeft het wachtwoord
                zelf door.
              </p>
            </div>
            <div class="formulier-raster">
              <div class="veld">
                <label for="bh-voornaam">Voornaam</label>
                <input
                  id="bh-voornaam"
                  class="invoer"
                  name="bhVoornaam"
                  autocomplete="off"
                  [(ngModel)]="beheerder.voornaam"
                />
              </div>
              <div class="veld">
                <label for="bh-achternaam">Achternaam</label>
                <input
                  id="bh-achternaam"
                  class="invoer"
                  name="bhAchternaam"
                  required
                  autocomplete="off"
                  [(ngModel)]="beheerder.achternaam"
                />
              </div>
            </div>
            <div class="veld">
              <label for="bh-email">E-mailadres</label>
              <input
                id="bh-email"
                class="invoer"
                type="email"
                name="bhEmail"
                required
                autocomplete="off"
                [(ngModel)]="beheerder.email"
              />
            </div>
            <div class="veld">
              <label for="bh-wachtwoord">Wachtwoord</label>
              <div class="invoer-met-knop">
                <input
                  id="bh-wachtwoord"
                  class="invoer mono"
                  name="bhWachtwoord"
                  required
                  autocomplete="off"
                  [(ngModel)]="beheerder.wachtwoord"
                />
                <button type="button" class="knop knop-tweede" (click)="stelWachtwoordVoor()">
                  Genereer
                </button>
              </div>
              <span class="hulp">Minimaal 12 tekens.</span>
            </div>
          </section>

          <div class="knoppen">
            <button class="knop" type="submit" [disabled]="bezig()">VvE aanmaken</button>
            <a class="knop knop-tekst" routerLink="/beheer">Annuleren</a>
          </div>
        </form>
      }
    </div>
  `,
})
export class NieuweVvePage {
  readonly #api = inject(VveBeheerService);
  /**
   * Formuliervelden zijn gewone velden (voor ngModel). De app draait zoneless,
   * dus na een asynchrone toewijzing moet het scherm zelf om hertekening vragen.
   */
  readonly #cdr = inject(ChangeDetectorRef);

  readonly maanden = MAANDEN;
  vve = leegVve();
  beheerder = leegBeheerder();
  readonly modelreglementen = signal<string[]>([]);
  readonly bezig = signal(false);
  readonly fout = signal<ApiFout | null>(null);
  readonly uitgereikt = signal<{ vve: string; email: string; wachtwoord: string } | null>(null);

  constructor() {
    void this.#laad();
  }

  async #laad(): Promise<void> {
    try {
      this.modelreglementen.set((await this.#api.keuzes()).modelreglementen);
      await this.stelWachtwoordVoor();
    } catch (e: unknown) {
      this.fout.set(e as ApiFout);
    }
  }

  async stelWachtwoordVoor(): Promise<void> {
    try {
      this.beheerder.wachtwoord = await this.#api.wachtwoordVoorstel();
      this.#cdr.markForCheck();
    } catch (e: unknown) {
      this.fout.set(e as ApiFout);
    }
  }

  async maak(): Promise<void> {
    this.bezig.set(true);
    this.fout.set(null);
    try {
      const { email, wachtwoord } = this.beheerder;
      await this.#api.maak(
        zonderLeeg(this.vve) as VveInvoer,
        zonderLeeg(this.beheerder) as BeheerderInvoer,
      );
      this.uitgereikt.set({ vve: this.vve.naam, email: email.trim(), wachtwoord });
      this.vve = leegVve();
      this.beheerder = leegBeheerder();
      await this.stelWachtwoordVoor();
      window.scrollTo({ top: 0 });
    } catch (e: unknown) {
      this.fout.set(e as ApiFout);
    } finally {
      this.bezig.set(false);
    }
  }
}
