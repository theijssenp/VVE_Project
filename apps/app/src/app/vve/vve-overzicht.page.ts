/**
 * Startscherm van het bestuur van de actieve VvE.
 *
 * De spec (§9) wil hier op termijn een actielijst: openstaande posten,
 * ongematchte banktransacties, verlopende polissen, ALV zonder notulen. Die
 * gegevens hebben nog geen scherm. Wat er wél is: de stand van de
 * wooneenheden — en precies daar zit nu het werk (breukdelen compleet maken,
 * eigenaren toegang geven). Dat staat hier dus als actie, met cijfers.
 */
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { AuthService } from '../kern/auth.service.js';
import type { ApiFout } from '../kern/fout.js';
import { kiesVve, rolLabel, vvesMetRollen } from '../kern/start-route.js';
import { FoutMeldingComponent } from '../ui/fout-melding.component.js';
import { IcoonComponent } from '../ui/icoon.component.js';
import { maandNaam } from '../ui/opmaak.js';
import { EenhedenService, type EenhedenOverzicht } from './eenheden.service.js';

@Component({
  selector: 'vve-overzicht',
  standalone: true,
  imports: [RouterLink, FoutMeldingComponent, IcoonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="pagina">
      @if (vve(); as v) {
        <div class="pagina-kop">
          <div>
            <h1>{{ v.naam }}</h1>
            <p class="zacht">
              {{ v.plaats ?? 'Plaats onbekend' }} · boekjaar begint in
              {{ maandNaam(v.boekjaarStartmaand) }}
            </p>
          </div>
          <span class="badge" [class.badge-goed]="v.status === 'actief'">
            {{ v.status === 'actief' ? 'Actief' : 'Gearchiveerd' }}
          </span>
        </div>
      }

      <vve-fout [fout]="fout()" />

      @if (eenheden(); as o) {
        <div class="raster">
          <div class="kaart">
            <div class="zacht klein">Wooneenheden</div>
            <div class="kerncijfer">{{ o.eenheden.length }}</div>
          </div>
          <div class="kaart">
            <div class="zacht klein">Zonder eigenaar met toegang</div>
            <div class="kerncijfer">{{ zonderEigenaar() }}</div>
          </div>
          <div class="kaart">
            <div class="zacht klein">Breukdelen ingevoerd</div>
            <div class="kerncijfer">
              {{ o.somTeller }}<span class="zacht" style="font-size: 1rem"> / {{ o.noemer }}</span>
            </div>
          </div>
        </div>

        <section class="sectie" aria-labelledby="kop-acties">
          <h2 id="kop-acties">Te doen</h2>
          @if (acties().length > 0) {
            <div class="kaart">
              <ul class="lijst">
                @for (a of acties(); track a.tekst) {
                  <li class="regel">
                    <span><span class="badge badge-let-op">Let op</span>&nbsp; {{ a.tekst }}</span>
                    <a class="knop knop-tweede knop-klein" routerLink="/vve/eenheden">{{
                      a.knop
                    }}</a>
                  </li>
                }
              </ul>
            </div>
          } @else {
            <div class="melding melding-goed" role="status">
              <p>Alle wooneenheden zijn ingevoerd en hebben een eigenaar met toegang.</p>
            </div>
          }
        </section>
      } @else if (!fout()) {
        <p class="zacht" role="status">Gegevens worden geladen…</p>
      }

      <section class="sectie" aria-labelledby="kop-snel">
        <h2 id="kop-snel">Beheren</h2>
        <div class="raster">
          <a class="kaart tegel" routerLink="/vve/eenheden">
            <span class="tegel-icoon"><vve-icoon naam="eenheden" /></span>
            <span style="flex: 1">
              <strong>Wooneenheden en eigenaren</strong><br />
              <span class="zacht klein">Eenheden toevoegen, eigenaren toegang geven</span>
            </span>
            <vve-icoon naam="pijl-rechts" />
          </a>
          <a class="kaart tegel" routerLink="/vve/bijdragen">
            <span class="tegel-icoon"><vve-icoon naam="euro" /></span>
            <span style="flex: 1">
              <strong>Bijdragen</strong><br />
              <span class="zacht klein">Bedragen per eenheid vaststellen</span>
            </span>
            <vve-icoon naam="pijl-rechts" />
          </a>
          <a class="kaart tegel" routerLink="/documenten">
            <span class="tegel-icoon"><vve-icoon naam="document" /></span>
            <span style="flex: 1">
              <strong>Documenten</strong><br />
              <span class="zacht klein">Notulen, agenda's en reglementen delen</span>
            </span>
            <vve-icoon naam="pijl-rechts" />
          </a>
          @if (vve()?.portaal) {
            <a class="kaart tegel" routerLink="/portaal">
              <span class="tegel-icoon"><vve-icoon naam="huis" /></span>
              <span style="flex: 1">
                <strong>Mijn woning</strong><br />
                <span class="zacht klein">Zoals eigenaren het zien</span>
              </span>
              <vve-icoon naam="pijl-rechts" />
            </a>
          }
        </div>
      </section>

      <p class="zacht klein sectie">
        Nota's, bankimport, begroting en het plannen van vergaderingen krijgen hier een plek zodra
        die schermen gebouwd zijn. U bent ingelogd als {{ rollen() }}.
      </p>
    </div>
  `,
})
export class VveOverzichtPage {
  readonly #auth = inject(AuthService);
  readonly #eenheden = inject(EenhedenService);

  readonly vve = computed(() =>
    kiesVve(vvesMetRollen(this.#auth.profiel()?.vves ?? []), this.#auth.actieveVveId()),
  );
  readonly rollen = computed(() =>
    (this.vve()?.rollen ?? []).map(rolLabel).join(', ').toLowerCase(),
  );
  readonly eenheden = signal<EenhedenOverzicht | null>(null);
  readonly fout = signal<ApiFout | null>(null);
  readonly maandNaam = maandNaam;

  readonly zonderEigenaar = computed(
    () => this.eenheden()?.eenheden.filter((e) => e.eigenaren.length === 0).length ?? 0,
  );

  readonly acties = computed(() => {
    const o = this.eenheden();
    if (o === null) return [];
    const lijst: { tekst: string; knop: string }[] = [];
    if (o.eenheden.length === 0) {
      lijst.push({ tekst: 'Er zijn nog geen wooneenheden ingevoerd.', knop: 'Eenheid toevoegen' });
    } else if (o.verschil !== 0) {
      lijst.push({
        tekst: `De breukdelen tellen op tot ${String(o.somTeller)} van de ${String(o.noemer)}; er ontbreken eenheden of de splitsingsakte is niet volledig overgenomen.`,
        knop: 'Bekijken',
      });
    }
    const zonder = this.zonderEigenaar();
    if (zonder > 0) {
      lijst.push({
        tekst: `${String(zonder)} ${zonder === 1 ? 'eenheid heeft' : 'eenheden hebben'} nog geen eigenaar met toegang.`,
        knop: 'Eigenaren toevoegen',
      });
    }
    return lijst;
  });

  constructor() {
    void this.#laad();
  }

  async #laad(): Promise<void> {
    try {
      this.eenheden.set(await this.#eenheden.lijst());
    } catch (e: unknown) {
      this.fout.set(e as ApiFout);
    }
  }
}
