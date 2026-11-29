/**
 * Alle VvE's — de beheeromgeving van de applicatiebeheerder (V01 · AC1.1–1.5).
 *
 * De lijst staat voorop; een nieuwe VvE opvoeren is een eigen scherm
 * (`/beheer/nieuw`), zodat dit scherm niet begint met een formulier van
 * zestien velden.
 *
 * **Wachtwoorden.** Zolang SMTP niet bruikbaar is, reikt de
 * applicatiebeheerder wachtwoorden zelf uit en geeft hij ze buiten de
 * applicatie om door. Daarna zijn ze niet meer op te vragen (argon2id-hash),
 * dus ze blijven één keer zichtbaar staan.
 */
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import type { ApiFout } from '../kern/fout.js';
import { FoutMeldingComponent } from '../ui/fout-melding.component.js';
import { GeheimComponent } from '../ui/geheim.component.js';
import { IcoonComponent } from '../ui/icoon.component.js';
import { maandNaam, moment } from '../ui/opmaak.js';
import { type Beheerder, type Vve, VveBeheerService } from './vve.service.js';

@Component({
  selector: 'vve-beheer',
  standalone: true,
  imports: [RouterLink, FoutMeldingComponent, GeheimComponent, IcoonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="pagina">
      <div class="pagina-kop">
        <div>
          <h1>Alle VvE's</h1>
          <p class="zacht">VvE's opvoeren, archiveren en beheerders toegang geven.</p>
        </div>
        <a class="knop" routerLink="/beheer/nieuw"
          ><vve-icoon naam="plus" [maat]="18" /> Nieuwe VvE</a
        >
      </div>

      <vve-fout [fout]="fout()" />

      @if (uitgereikt(); as u) {
        <vve-geheim
          titel="Nieuw wachtwoord — noteer dit nu"
          [regels]="[
            { label: 'Gebruikersnaam', waarde: u.email },
            { label: 'Wachtwoord', waarde: u.wachtwoord },
          ]"
          (sluiten)="uitgereikt.set(null)"
        >
          <p>Dit wachtwoord is nergens meer op te vragen. Geef het persoonlijk door.</p>
        </vve-geheim>
      }

      @if (vves(); as lijst) {
        <div class="tabel-houder">
          <table class="tabel">
            <thead>
              <tr>
                <th scope="col">VvE</th>
                <th scope="col">Eenheden</th>
                <th scope="col">Beheerders</th>
                <th scope="col">Status</th>
                <th scope="col"><span class="visueel-verborgen">Acties</span></th>
              </tr>
            </thead>
            <tbody>
              @for (v of lijst; track v.id) {
                <tr>
                  <td class="hoofd">
                    {{ v.naam }}
                    <div class="zacht klein" style="font-weight: 400">
                      {{ v.plaats ?? 'Plaats onbekend' }} · boekjaar vanaf
                      {{ maandNaam(v.boekjaarStartmaand) }}
                    </div>
                  </td>
                  <td data-label="Eenheden">{{ v.aantalEenheden }}</td>
                  <td data-label="Beheerders">
                    <span>
                      @for (b of v.beheerders; track b.persoonId) {
                        <div style="margin-bottom: 6px">
                          {{ b.naam }}
                          <div class="zacht klein">
                            {{ b.email }} ·
                            {{
                              b.laatsteLoginOp
                                ? 'laatst ingelogd ' + moment(b.laatsteLoginOp)
                                : 'nog nooit ingelogd'
                            }}
                          </div>
                          <button
                            type="button"
                            class="knop knop-tekst knop-klein"
                            style="padding: 0"
                            (click)="nieuwWachtwoord(v, b)"
                          >
                            Nieuw wachtwoord uitreiken
                          </button>
                        </div>
                      } @empty {
                        <span class="badge badge-fout">Geen beheerder</span>
                      }
                    </span>
                  </td>
                  <td data-label="Status">
                    <span class="badge" [class.badge-goed]="v.status === 'actief'">
                      {{ v.status === 'actief' ? 'Actief' : 'Gearchiveerd' }}
                    </span>
                  </td>
                  <td class="acties rechts">
                    <button
                      type="button"
                      class="knop knop-klein"
                      [class.knop-gevaar]="v.status === 'actief'"
                      [class.knop-tweede]="v.status !== 'actief'"
                      (click)="wisselStatus(v)"
                    >
                      {{ v.status === 'actief' ? 'Archiveren' : 'Heractiveren' }}
                    </button>
                  </td>
                </tr>
              } @empty {
                <tr>
                  <td colspan="5" class="leeg">Nog geen VvE's. Begin met "Nieuwe VvE".</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      } @else if (!fout()) {
        <p class="zacht" role="status">Gegevens worden geladen…</p>
      }
    </div>
  `,
})
export class BeheerPage {
  readonly #api = inject(VveBeheerService);

  readonly vves = signal<Vve[] | null>(null);
  readonly fout = signal<ApiFout | null>(null);
  /** Het zojuist uitgereikte wachtwoord; alleen in beeld, nooit opgeslagen. */
  readonly uitgereikt = signal<{ email: string; wachtwoord: string } | null>(null);
  readonly maandNaam = maandNaam;
  readonly moment = moment;

  constructor() {
    void this.#laad();
  }

  async #laad(): Promise<void> {
    try {
      this.vves.set(await this.#api.lijst());
    } catch (e: unknown) {
      this.fout.set(e as ApiFout);
    }
  }

  async nieuwWachtwoord(v: Vve, b: Beheerder): Promise<void> {
    const ok = confirm(
      `Nieuw wachtwoord uitreiken aan ${b.naam} (${v.naam})?\n\nHet huidige wachtwoord werkt daarna niet meer en lopende sessies worden afgemeld.`,
    );
    if (!ok) return;
    this.fout.set(null);
    try {
      const wachtwoord = await this.#api.wachtwoordVoorstel();
      await this.#api.zetWachtwoord(v.id, b.persoonId, wachtwoord);
      this.uitgereikt.set({ email: b.email, wachtwoord });
      window.scrollTo({ top: 0, behavior: 'smooth' });
      await this.#laad();
    } catch (e: unknown) {
      this.fout.set(e as ApiFout);
    }
  }

  async wisselStatus(v: Vve): Promise<void> {
    const archiveren = v.status === 'actief';
    if (
      archiveren &&
      !confirm(`${v.naam} archiveren? Gebruikers kunnen daarna niets meer wijzigen.`)
    ) {
      return;
    }
    this.fout.set(null);
    try {
      await this.#api.zetStatus(v.id, archiveren ? 'gearchiveerd' : 'actief');
      await this.#laad();
    } catch (e: unknown) {
      this.fout.set(e as ApiFout);
    }
  }
}
