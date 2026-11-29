/**
 * Startscherm van de eigenaar — blok V07 (spec M14 · AC14.1–14.2).
 *
 * Rustig en mobiel eerst (§9): bovenaan per woning wat iemand het eerst wil
 * weten — staat er iets open? — daaronder de laatste betalingen en de
 * mededelingen. Eigen gegevens staan onder "Mijn account", net als bij de
 * andere rollen.
 *
 * De actieve VvE regelt de routebewaking (`vereistPortaalrol`) vóór dit scherm
 * laadt; zonder die stap weigerde de server `/portaal` en bleef dit scherm leeg.
 */
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { AuthService } from '../kern/auth.service.js';
import type { ApiFout } from '../kern/fout.js';
import { FoutMeldingComponent } from '../ui/fout-melding.component.js';
import { IcoonComponent } from '../ui/icoon.component.js';
import { datum, euro } from '../ui/opmaak.js';
import { PortaalService, type PortaalOverzicht } from './portaal.service.js';

@Component({
  selector: 'vve-portaal',
  standalone: true,
  imports: [RouterLink, FoutMeldingComponent, IcoonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="pagina">
      <div class="pagina-kop">
        <div>
          <h1>Welkom{{ voornaam() ? ', ' + voornaam() : '' }}</h1>
          <p class="zacht">Uw woning, betalingen en het nieuws van de VvE.</p>
        </div>
      </div>

      <vve-fout [fout]="fout()" />

      @if (laden()) {
        <p class="zacht" role="status">Gegevens worden geladen…</p>
      } @else if (overzicht(); as o) {
        <section aria-labelledby="kop-woning">
          <h2 id="kop-woning" class="visueel-verborgen">Mijn woning</h2>
          <div class="raster">
            @for (e of o.eenheden; track e.eenheidId) {
              <article class="kaart">
                <div class="kaart-kop">
                  <div>
                    <h3>{{ e.code }}</h3>
                    <span class="zacht klein">{{ e.type }}</span>
                  </div>
                  @if (e.openstaandCenten > 0) {
                    <span class="badge badge-let-op">Openstaand</span>
                  } @else {
                    <span class="badge badge-goed">Alles betaald</span>
                  }
                </div>
                <div class="zacht klein">Nog te betalen</div>
                <div class="kerncijfer bedrag">{{ euro(e.openstaandCenten) }}</div>
                @if (e.oudsteVervaldatum !== null && e.openstaandCenten > 0) {
                  <p class="klein">Oudste nota vervalt op {{ datum(e.oudsteVervaldatum) }}</p>
                }
                @if (e.creditSaldoCenten > 0) {
                  <p class="klein">
                    Vooruitbetaald: <span class="bedrag">{{ euro(e.creditSaldoCenten) }}</span>
                  </p>
                }
                <dl class="gegevens klein" style="margin-top: 12px">
                  <dt>Breukdeel</dt>
                  <dd>
                    {{ e.breukdeelTeller }}/{{ e.breukdeelNoemer }}
                    <span class="zacht">(uw aandeel in de kosten)</span>
                  </dd>
                  @if (e.aandeelPromille !== 1000) {
                    <dt>Uw eigendomsdeel</dt>
                    <dd>{{ e.aandeelPromille / 10 }}%</dd>
                  }
                  @if (e.isPrimairContact) {
                    <dt>Contact</dt>
                    <dd>U ontvangt de nota's</dd>
                  }
                </dl>
              </article>
            } @empty {
              <div class="kaart leeg">
                U staat (nu) niet als eigenaar van een woning in deze VvE geregistreerd. Klopt dat
                niet? Neem contact op met het bestuur.
              </div>
            }
          </div>
        </section>

        <div class="raster sectie">
          <section class="kaart" aria-labelledby="kop-betalingen">
            <h2 id="kop-betalingen">Laatste betalingen</h2>
            <ul class="lijst">
              @for (b of o.betalingen; track b.id) {
                <li>
                  <div class="regel">
                    <span>{{ datum(b.datum) }}</span>
                    <strong class="bedrag">{{ euro(b.bedragCent) }}</strong>
                  </div>
                  <div class="zacht klein">{{ b.omschrijving ?? b.bron }}</div>
                </li>
              } @empty {
                <li class="zacht">Nog geen betalingen ontvangen.</li>
              }
            </ul>
          </section>

          <section class="kaart" aria-labelledby="kop-mededelingen">
            <h2 id="kop-mededelingen">Mededelingen</h2>
            <ul class="lijst">
              @for (m of o.mededelingen; track m.id) {
                <li>
                  <h3>{{ m.titel }}</h3>
                  <p style="white-space: pre-line">{{ m.inhoud }}</p>
                  <div class="zacht klein">{{ datum(m.gepubliceerdOp) }}</div>
                </li>
              } @empty {
                <li class="zacht">Er zijn geen mededelingen.</li>
              }
            </ul>
          </section>
        </div>
      }

      <a class="kaart tegel sectie" routerLink="/account">
        <span class="tegel-icoon"><vve-icoon naam="persoon" /></span>
        <span style="flex: 1">
          <strong>Mijn gegevens en beveiliging</strong><br />
          <span class="zacht klein">Adres, telefoon, hoe u post ontvangt, tweede factor</span>
        </span>
        <vve-icoon naam="pijl-rechts" />
      </a>
    </div>
  `,
})
export class PortaalPage {
  readonly #auth = inject(AuthService);
  readonly #portaal = inject(PortaalService);

  readonly overzicht = signal<PortaalOverzicht | null>(null);
  readonly fout = signal<ApiFout | null>(null);
  readonly laden = signal(true);
  readonly voornaam = computed(() => this.#auth.profiel()?.naam.split(' ')[0] ?? '');

  readonly euro = euro;
  readonly datum = datum;

  constructor() {
    void this.#laad();
  }

  async #laad(): Promise<void> {
    try {
      this.overzicht.set(await this.#portaal.overzicht());
    } catch (e: unknown) {
      this.fout.set(e as ApiFout);
    } finally {
      this.laden.set(false);
    }
  }
}
