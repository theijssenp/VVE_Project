/**
 * Mijn account — voor elke rol hetzelfde scherm: eigen gegevens (AC14.3),
 * de tweede factor (F07, §7.6/§8.5), de apparaten met een sessie, en
 * uitloggen.
 *
 * Eerder stonden deze dingen verspreid: gegevens en apparaten alleen op het
 * portaal, de tweede factor op een los scherm met een "Terug"-knop. Juist de
 * rollen die de tweede factor nodig hebben kwamen nooit op het portaal.
 *
 * De gegevens-endpoints zijn tenant-scoped: zonder actieve VvE op de sessie
 * weigert de server ze. Wie in geen enkele VvE een rol heeft (alleen
 * applicatiebeheerder), krijgt die sectie dus niet te zien.
 */
import { ChangeDetectorRef, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';

import {
  type Apparaat,
  AuthService,
  type MfaStatus,
  type TotpActivatie,
} from '../kern/auth.service.js';
import type { ApiFout } from '../kern/fout.js';
import { kiesVve, vvesMetRollen } from '../kern/start-route.js';
import { PortaalService, type GegevensWijziging } from '../portaal/portaal.service.js';
import { FoutMeldingComponent } from '../ui/fout-melding.component.js';
import { GeheimComponent } from '../ui/geheim.component.js';
import { IcoonComponent } from '../ui/icoon.component.js';
import { moment } from '../ui/opmaak.js';

function leegFormulier(): Required<GegevensWijziging> {
  return {
    voornaam: '',
    tussenvoegsel: '',
    achternaam: '',
    telefoon: '',
    corrStraat: '',
    corrHuisnummer: '',
    corrPostcode: '',
    corrPlaats: '',
    communicatieWijze: 'email',
  };
}

@Component({
  selector: 'vve-account',
  standalone: true,
  imports: [FormsModule, FoutMeldingComponent, GeheimComponent, IcoonComponent],
  template: `
    <div class="pagina pagina-smal">
      <div class="pagina-kop">
        <div>
          <h1>Mijn account</h1>
          <p class="zacht">{{ profiel()?.email }}</p>
        </div>
      </div>

      @if (geenVve()) {
        <div class="melding melding-info" role="status">
          <p>
            Er is (nog) geen VvE aan uw account gekoppeld. Heeft u een uitnodiging verwacht? Neem
            contact op met het bestuur van uw VvE.
          </p>
        </div>
      }

      <!-- Eigen gegevens -->
      @if (!geenVve()) {
        <section class="kaart" aria-labelledby="kop-gegevens">
          <h2 id="kop-gegevens">Mijn gegevens</h2>
          <p class="zacht klein">Het bestuur gebruikt deze gegevens voor nota's en post.</p>
          <vve-fout [fout]="gegevensFout()" />
          @if (opgeslagen()) {
            <div class="melding melding-goed" role="status">
              <p>Uw gegevens zijn opgeslagen.</p>
            </div>
          }
          <form class="formulier" (ngSubmit)="bewaarGegevens()">
            <div class="formulier-raster">
              <div class="veld">
                <label for="voornaam">Voornaam</label>
                <input
                  id="voornaam"
                  class="invoer"
                  name="voornaam"
                  autocomplete="given-name"
                  [(ngModel)]="formulier.voornaam"
                />
              </div>
              <div class="veld">
                <label for="tussenvoegsel">Tussenvoegsel</label>
                <input
                  id="tussenvoegsel"
                  class="invoer"
                  name="tussenvoegsel"
                  [(ngModel)]="formulier.tussenvoegsel"
                />
              </div>
              <div class="veld">
                <label for="achternaam">Achternaam</label>
                <input
                  id="achternaam"
                  class="invoer"
                  name="achternaam"
                  autocomplete="family-name"
                  required
                  [(ngModel)]="formulier.achternaam"
                />
              </div>
              <div class="veld">
                <label for="telefoon">Telefoon</label>
                <input
                  id="telefoon"
                  class="invoer"
                  type="tel"
                  name="telefoon"
                  autocomplete="tel"
                  [(ngModel)]="formulier.telefoon"
                />
              </div>
            </div>

            <fieldset class="groep">
              <legend>Correspondentieadres</legend>
              <p class="zacht klein" style="margin: -8px 0 0">
                Alleen invullen als u post op een ander adres wilt ontvangen dan uw woning.
              </p>
              <div class="formulier-raster">
                <div class="veld">
                  <label for="straat">Straat</label>
                  <input
                    id="straat"
                    class="invoer"
                    name="straat"
                    autocomplete="address-line1"
                    [(ngModel)]="formulier.corrStraat"
                  />
                </div>
                <div class="veld">
                  <label for="huisnummer">Huisnummer</label>
                  <input
                    id="huisnummer"
                    class="invoer"
                    name="huisnummer"
                    [(ngModel)]="formulier.corrHuisnummer"
                  />
                </div>
                <div class="veld">
                  <label for="postcode">Postcode</label>
                  <input
                    id="postcode"
                    class="invoer"
                    name="postcode"
                    autocomplete="postal-code"
                    [(ngModel)]="formulier.corrPostcode"
                  />
                </div>
                <div class="veld">
                  <label for="plaats">Plaats</label>
                  <input
                    id="plaats"
                    class="invoer"
                    name="plaats"
                    autocomplete="address-level2"
                    [(ngModel)]="formulier.corrPlaats"
                  />
                </div>
              </div>
            </fieldset>

            <div class="veld">
              <label for="wijze">Hoe wilt u nota's en post ontvangen?</label>
              <select
                id="wijze"
                class="invoer"
                name="wijze"
                [(ngModel)]="formulier.communicatieWijze"
              >
                <option value="email">Per e-mail</option>
                <option value="post">Per post</option>
                <option value="beide">Per e-mail én per post</option>
              </select>
            </div>

            <div>
              <button class="knop" type="submit" [disabled]="bewaren()">
                {{ bewaren() ? 'Bezig met opslaan…' : 'Gegevens opslaan' }}
              </button>
            </div>
          </form>
        </section>
      }

      <!-- Tweede factor -->
      <section class="kaart" aria-labelledby="kop-beveiliging">
        <div class="kaart-kop">
          <h2 id="kop-beveiliging">Tweede factor</h2>
          @if (mfa(); as m) {
            <span class="badge" [class.badge-goed]="m.actief" [class.badge-let-op]="!m.actief">
              {{ m.actief ? 'Aan' : 'Uit' }}
            </span>
          }
        </div>
        <vve-fout [fout]="mfaFout()" />
        @if (activatie(); as a) {
          <vve-geheim
            titel="Noteer dit nu — het is niet opnieuw op te vragen"
            [regels]="[
              { label: 'Sleutel voor uw authenticator-app', waarde: a.secret },
              { label: 'Herstelcodes (elk één keer bruikbaar)', waarde: a.herstelcodes.join('  ') },
            ]"
            (sluiten)="activatie.set(null)"
          >
            <p>
              Voer de sleutel in uw authenticator-app in (bijvoorbeeld Google Authenticator of
              Microsoft Authenticator). Bewaar de herstelcodes op een veilige plek, voor als u uw
              telefoon kwijtraakt.
            </p>
          </vve-geheim>
        }
        @if (mfa(); as m) {
          @if (m.actief) {
            <p>
              Ingesteld met
              {{ m.totp ? 'een authenticator-app' : '' }}{{ m.totp && m.passkeys > 0 ? ' en ' : ''
              }}{{ m.passkeys > 0 ? m.passkeys + ' passkey(s)' : '' }}.
            </p>
          } @else {
            <p>
              Met een tweede factor kan niemand met alleen uw wachtwoord bij geldzaken. Voor het
              bestuur is hij nodig voor incasso, IBAN-wijzigingen, gebruikersrollen en het afsluiten
              van een boekjaar.
            </p>
            <button class="knop" type="button" (click)="activeer()" [disabled]="mfaBezig()">
              <vve-icoon naam="schild" [maat]="18" /> Authenticator-app instellen
            </button>
          }
        } @else if (!mfaFout()) {
          <p class="zacht" role="status">Bezig met laden…</p>
        }
      </section>

      <!-- Apparaten -->
      <section class="kaart" aria-labelledby="kop-apparaten">
        <h2 id="kop-apparaten">Ingelogde apparaten</h2>
        <p class="zacht klein">
          Ziet u een apparaat dat u niet kent? Wijzig dan uw wachtwoord via het bestuur.
        </p>
        <ul class="lijst">
          @for (a of apparaten(); track a.sessieId) {
            <li class="regel">
              <span>
                {{ a.apparaatNaam ?? a.platform ?? 'Onbekend apparaat' }}<br />
                <span class="zacht klein">Laatst gebruikt: {{ moment(a.laatsteGebruiktOp) }}</span>
              </span>
              <span class="badge" [class.badge-goed]="a.actief">
                {{ a.actief ? 'Actief' : 'Afgemeld' }}
              </span>
            </li>
          } @empty {
            <li class="zacht">Geen apparaten gevonden.</li>
          }
        </ul>
      </section>

      <div class="sectie">
        <button class="knop knop-tweede knop-breed" type="button" (click)="uitloggen()">
          <vve-icoon naam="uitloggen" [maat]="18" /> Uitloggen
        </button>
      </div>
    </div>
  `,
  styles: [':host .kaart + .kaart { margin-top: 16px; }'],
})
export class AccountPage {
  readonly #auth = inject(AuthService);
  readonly #portaal = inject(PortaalService);
  readonly #router = inject(Router);
  /**
   * Formuliervelden zijn gewone velden (voor ngModel). De app draait zoneless,
   * dus na een asynchrone toewijzing moet het scherm zelf om hertekening vragen.
   */
  readonly #cdr = inject(ChangeDetectorRef);

  readonly profiel = this.#auth.profiel;
  readonly geenVve = computed(() => vvesMetRollen(this.profiel()?.vves ?? []).length === 0);

  formulier = leegFormulier();
  readonly gegevensFout = signal<ApiFout | null>(null);
  readonly bewaren = signal(false);
  readonly opgeslagen = signal(false);

  readonly mfa = signal<MfaStatus | null>(null);
  readonly mfaFout = signal<ApiFout | null>(null);
  readonly mfaBezig = signal(false);
  /** Het zojuist uitgereikte secret; alleen in beeld, nooit opgeslagen. */
  readonly activatie = signal<TotpActivatie | null>(null);

  readonly apparaten = signal<Apparaat[]>([]);
  readonly moment = moment;

  constructor() {
    void this.#laadGegevens();
    void this.#laadMfa();
    void this.#laadApparaten();
  }

  async #laadGegevens(): Promise<void> {
    const vves = vvesMetRollen(this.profiel()?.vves ?? []);
    const vve = kiesVve(vves, this.#auth.actieveVveId());
    if (vve === null) return;
    try {
      await this.#auth.kiesActieveVve(vve.vveId);
      const g = await this.#portaal.gegevens();
      this.formulier = {
        voornaam: g.voornaam ?? '',
        tussenvoegsel: g.tussenvoegsel ?? '',
        achternaam: g.achternaam,
        telefoon: g.telefoon ?? '',
        corrStraat: g.corrStraat ?? '',
        corrHuisnummer: g.corrHuisnummer ?? '',
        corrPostcode: g.corrPostcode ?? '',
        corrPlaats: g.corrPlaats ?? '',
        communicatieWijze: g.communicatieWijze,
      };
      this.#cdr.markForCheck();
      this.gegevensFout.set(null);
    } catch (e: unknown) {
      this.gegevensFout.set(e as ApiFout);
    }
  }

  async #laadMfa(): Promise<void> {
    try {
      this.mfa.set(await this.#auth.mfaStatus());
    } catch (e: unknown) {
      this.mfaFout.set(e as ApiFout);
    }
  }

  async #laadApparaten(): Promise<void> {
    try {
      this.apparaten.set(await this.#auth.apparaten());
    } catch {
      // Bijzaak op dit scherm; de lege toestand zegt genoeg.
    }
  }

  async bewaarGegevens(): Promise<void> {
    this.bewaren.set(true);
    this.opgeslagen.set(false);
    this.gegevensFout.set(null);
    try {
      await this.#portaal.wijzigGegevens({ ...this.formulier });
      this.opgeslagen.set(true);
      // De naam in de kop komt uit het profiel.
      await this.#auth.laadProfiel();
    } catch (e: unknown) {
      this.gegevensFout.set(e as ApiFout);
    } finally {
      this.bewaren.set(false);
    }
  }

  async activeer(): Promise<void> {
    this.mfaBezig.set(true);
    this.mfaFout.set(null);
    try {
      this.activatie.set(await this.#auth.activeerTotp());
      await this.#laadMfa();
    } catch (e: unknown) {
      this.mfaFout.set(e as ApiFout);
    } finally {
      this.mfaBezig.set(false);
    }
  }

  async uitloggen(): Promise<void> {
    try {
      await this.#auth.uitloggen();
    } finally {
      await this.#router.navigate(['/inloggen']);
    }
  }
}
