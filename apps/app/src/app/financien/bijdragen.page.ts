/**
 * Bijdragen — de lijst van bijdrageschema's per boekjaar (M5).
 *
 * Een schema is "wat iedere eenheid per jaar betaalt, vanaf welke datum".
 * Vanaf hier begint een nieuw schema (stap 1 van "Bijdragen vaststellen");
 * de bedragen en de controle staan op het schema zelf
 * (`bijdrageschema.page.ts`).
 */
import { ChangeDetectorRef, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';

import type { ApiFout } from '../kern/fout.js';
import { DialoogComponent } from '../ui/dialoog.component.js';
import { FoutMeldingComponent } from '../ui/fout-melding.component.js';
import { IcoonComponent } from '../ui/icoon.component.js';
import { datum, euro } from '../ui/opmaak.js';
import {
  type Boekjaar,
  BijdragenService,
  METHODEN,
  methodeLabel,
  type NieuwSchema,
  PERIODES,
  periodeLabel,
  type SchemaSamenvatting,
} from './bijdragen.service.js';

@Component({
  selector: 'vve-bijdragen',
  standalone: true,
  imports: [FormsModule, RouterLink, DialoogComponent, FoutMeldingComponent, IcoonComponent],
  template: `
    <div class="pagina">
      <div class="pagina-kop">
        <div>
          <h1>Bijdragen</h1>
          <p class="zacht">Wat elke eenheid betaalt, en vanaf wanneer.</p>
        </div>
        <button
          type="button"
          class="knop"
          [disabled]="bruikbareJaren().length === 0"
          (click)="openNieuw()"
        >
          <vve-icoon naam="plus" [maat]="18" /> Nieuw bijdrageschema
        </button>
      </div>

      <vve-fout [fout]="fout()" />

      @if (geladen()) {
        @if (bruikbareJaren().length === 0) {
          <div class="melding melding-let-op" role="status">
            <p>
              Er is nog geen boekjaar dat open staat of in voorbereiding is. Open eerst een
              boekjaar; daarna kunt u de bijdragen vaststellen.
            </p>
          </div>
        }

        <div class="tabel-houder">
          <table class="tabel">
            <thead>
              <tr>
                <th scope="col">Ingangsdatum</th>
                <th scope="col">Manier</th>
                <th scope="col" class="rechts">Per jaar, alle eenheden</th>
                <th scope="col">Status</th>
                <th scope="col"><span class="visueel-verborgen">Openen</span></th>
              </tr>
            </thead>
            <tbody>
              @for (s of schemas(); track s.id) {
                <tr>
                  <td class="hoofd">
                    {{ datum(s.ingangsdatum) }}
                    <div class="zacht klein" style="font-weight: 400">boekjaar {{ s.jaar }}</div>
                  </td>
                  <td data-label="Manier">
                    {{ methodeLabel(s.methode) }}, {{ periodeLabel(s.periodiciteit) }}
                  </td>
                  <td data-label="Per jaar" class="rechts getal">
                    {{ s.aantalRegels > 0 ? euro(s.jaarTotaalCent) : '—' }}
                  </td>
                  <td data-label="Status">
                    @if (s.status === 'vastgesteld') {
                      <span class="badge badge-goed">Vastgesteld</span>
                    } @else {
                      <span class="badge badge-let-op">Concept</span>
                    }
                  </td>
                  <td class="acties rechts">
                    <a class="knop knop-tweede knop-klein" [routerLink]="['/vve/bijdragen', s.id]">
                      {{ s.status === 'concept' ? 'Verder' : 'Bekijken' }}
                    </a>
                  </td>
                </tr>
              } @empty {
                <tr>
                  <td colspan="5" class="leeg">
                    Nog geen bijdrageschema. Begin met "Nieuw bijdrageschema".
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>

        <p class="zacht klein sectie">
          Een vastgesteld schema verandert niet meer: verstuurde nota's blijven kloppen. Gaan de
          bijdragen omhoog of omlaag, dan maakt u een nieuw schema met een latere ingangsdatum.
        </p>
      } @else if (!fout()) {
        <p class="zacht" role="status">Gegevens worden geladen…</p>
      }
    </div>

    <vve-dialoog titel="Nieuw bijdrageschema" [open]="nieuwOpen()" (sluiten)="nieuwOpen.set(false)">
      <vve-fout [fout]="dialoogFout()" />
      <form class="formulier" (ngSubmit)="maak()">
        <div class="formulier-raster">
          <div class="veld">
            <label for="boekjaar">Boekjaar</label>
            <select
              id="boekjaar"
              class="invoer"
              name="boekjaar"
              [(ngModel)]="nieuw.boekjaarId"
              (ngModelChange)="boekjaarGekozen()"
            >
              @for (j of bruikbareJaren(); track j.id) {
                <option [value]="j.id">
                  {{ j.jaar }}{{ j.status === 'concept' ? ' (in voorbereiding)' : '' }}
                </option>
              }
            </select>
          </div>
          <div class="veld">
            <label for="ingang">Ingangsdatum</label>
            <input
              id="ingang"
              class="invoer"
              type="date"
              name="ingang"
              required
              [(ngModel)]="nieuw.ingangsdatum"
            />
          </div>
        </div>

        <fieldset class="groep">
          <legend>Hoe wordt het bedrag bepaald?</legend>
          @for (m of methoden; track m.waarde) {
            <label class="keuze">
              <input type="radio" name="methode" [value]="m.waarde" [(ngModel)]="nieuw.methode" />
              <span>
                <strong>{{ m.label }}</strong
                ><br />
                <span class="zacht klein">{{ m.uitleg }}</span>
              </span>
            </label>
          }
        </fieldset>

        <div class="veld">
          <label for="periode">Hoe vaak krijgen eigenaren een nota?</label>
          <select id="periode" class="invoer" name="periode" [(ngModel)]="nieuw.periodiciteit">
            @for (p of periodes; track p.waarde) {
              <option [value]="p.waarde">{{ p.label }}</option>
            }
          </select>
        </div>

        <div class="knoppen">
          <button type="button" class="knop knop-tweede" (click)="nieuwOpen.set(false)">
            Annuleren
          </button>
          <button type="submit" class="knop" [disabled]="bezig()">Verder naar de bedragen</button>
        </div>
      </form>
    </vve-dialoog>
  `,
})
export class BijdragenPage {
  readonly #dienst = inject(BijdragenService);
  readonly #router = inject(Router);
  readonly #cd = inject(ChangeDetectorRef);

  readonly schemas = signal<SchemaSamenvatting[]>([]);
  readonly boekjaren = signal<Boekjaar[]>([]);
  readonly geladen = signal(false);
  readonly fout = signal<ApiFout | null>(null);
  readonly dialoogFout = signal<ApiFout | null>(null);
  readonly nieuwOpen = signal(false);
  readonly bezig = signal(false);

  readonly bruikbareJaren = computed(() =>
    this.boekjaren()
      .filter((j) => j.status !== 'afgesloten')
      .sort((a, b) => b.jaar - a.jaar),
  );

  readonly methoden = METHODEN;
  readonly periodes = PERIODES;
  readonly datum = datum;
  readonly euro = euro;
  readonly methodeLabel = methodeLabel;
  readonly periodeLabel = periodeLabel;

  nieuw: NieuwSchema = {
    boekjaarId: '',
    methode: 'vast_bedrag',
    periodiciteit: 'maand',
    ingangsdatum: '',
  };

  constructor() {
    void this.#laad();
  }

  async #laad(): Promise<void> {
    try {
      const [schemas, jaren] = await Promise.all([this.#dienst.lijst(), this.#dienst.boekjaren()]);
      this.schemas.set(schemas);
      this.boekjaren.set(jaren);
      this.geladen.set(true);
    } catch (e: unknown) {
      this.fout.set(e as ApiFout);
    }
  }

  openNieuw(): void {
    // Het oudste nog open jaar zonder vastgesteld schema ligt het meest voor de hand.
    const jaren = [...this.bruikbareJaren()].reverse();
    const zonder = jaren.find(
      (j) => !this.schemas().some((s) => s.boekjaarId === j.id && s.status === 'vastgesteld'),
    );
    const vorig = this.schemas().find((s) => s.status === 'vastgesteld');
    const jaar = zonder ?? jaren[0];
    this.nieuw = {
      boekjaarId: jaar?.id ?? '',
      methode: vorig?.methode ?? 'vast_bedrag',
      periodiciteit: vorig?.periodiciteit ?? 'maand',
      ingangsdatum: jaar?.startDatum ?? '',
    };
    this.dialoogFout.set(null);
    this.nieuwOpen.set(true);
    this.#cd.markForCheck();
  }

  boekjaarGekozen(): void {
    const jaar = this.boekjaren().find((j) => j.id === this.nieuw.boekjaarId);
    if (jaar !== undefined) this.nieuw.ingangsdatum = jaar.startDatum;
  }

  async maak(): Promise<void> {
    this.bezig.set(true);
    this.dialoogFout.set(null);
    try {
      const { id } = await this.#dienst.maak(this.nieuw);
      this.nieuwOpen.set(false);
      await this.#router.navigate(['/vve/bijdragen', id]);
    } catch (e: unknown) {
      this.dialoogFout.set(e as ApiFout);
    } finally {
      this.bezig.set(false);
    }
  }
}
