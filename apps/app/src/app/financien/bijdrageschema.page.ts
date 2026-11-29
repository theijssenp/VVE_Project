/**
 * Bijdragen vaststellen — stap 2 en 3 van de wizard (spec §9, M5 · AC5.1–AC5.5).
 *
 * Stap 1 (boekjaar, manier, ingangsdatum) gebeurt in de dialoog op de lijst.
 * Hier: de bedragen per eenheid (stap 2) en de controle (stap 3), die alle
 * gevolgen op één scherm toont: nieuw naast oud per eenheid (AC5.3), wie de
 * nota krijgt, eenheden zonder eigenaar, de dekking tegenover de begroting
 * (AC5.2) en de totalen. Vaststellen vraagt een uitdrukkelijke bevestiging
 * met die aantallen en bedragen; daarna ligt het schema vast (AC5.5).
 *
 * Bedragen worden opgeslagen als jaarbedrag. Invoeren mag per periode (zo
 * denken de meeste besturen: "€ 110 per maand") of per jaar (handig voor een
 * eenheid die € 400 per jaar betaalt maar wel maandelijks een nota krijgt).
 */
import { ChangeDetectorRef, Component, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';

import type { ApiFout } from '../kern/fout.js';
import { DialoogComponent } from '../ui/dialoog.component.js';
import { FoutMeldingComponent } from '../ui/fout-melding.component.js';
import { IcoonComponent } from '../ui/icoon.component.js';
import { centenUit, datum, euro, euroInvoer } from '../ui/opmaak.js';
import {
  BijdragenService,
  eerstePeriode,
  type EenheidVergelijking,
  methodeLabel,
  periodenVan,
  type SchemaDetail,
} from './bijdragen.service.js';

interface Regel {
  readonly id: string;
  readonly code: string;
  readonly eigenaar: string | null;
  readonly vorigJaarCent: number | null;
  exploitatie: string;
  reserve: string;
}

type Stap = 'bedragen' | 'controle';

const PERIODE_WOORD = { maand: 'maand', kwartaal: 'kwartaal', jaar: 'jaar' } as const;

@Component({
  selector: 'vve-bijdrageschema',
  standalone: true,
  imports: [FormsModule, RouterLink, DialoogComponent, FoutMeldingComponent, IcoonComponent],
  template: `
    <div class="pagina">
      <p class="klein"><a routerLink="/vve/bijdragen">← Alle bijdrageschema's</a></p>

      @if (detail(); as d) {
        <div class="pagina-kop">
          <div>
            <h1>Bijdragen vanaf {{ datum(d.schema.ingangsdatum) }}</h1>
            <p class="zacht">
              {{ methodeLabel(d.schema.methode) }} · één nota per {{ periodeWoord() }}
            </p>
          </div>
          @if (vastgesteld()) {
            <span class="badge badge-goed">Vastgesteld</span>
          } @else {
            <span class="badge badge-let-op">Concept</span>
          }
        </div>

        @if (!vastgesteld()) {
          <ol class="stappen" aria-label="Stappen">
            <li class="klaar">Uitgangspunten</li>
            <li
              [class.klaar]="stap() === 'controle'"
              [attr.aria-current]="stap() === 'bedragen' ? 'step' : null"
            >
              Bedragen per eenheid
            </li>
            <li [attr.aria-current]="stap() === 'controle' ? 'step' : null">
              Controleren en vaststellen
            </li>
          </ol>
        }

        <vve-fout [fout]="fout()" />

        @if (gelukt()) {
          <div class="melding melding-goed" role="status">
            <p>
              <strong>De bijdragen zijn vastgesteld.</strong> Vanaf
              {{ datum(d.schema.ingangsdatum) }} betalen {{ metNota().length }} eenheden samen
              {{ euro(jaarTotaal()) }} per jaar. U kunt nu de nota's laten maken.
            </p>
          </div>
        }

        @if (!vastgesteld() && stap() === 'bedragen') {
          <!-- ===== Stap 2: bedragen ===== -->
          @if (d.schema.methode === 'vast_bedrag') {
            <div class="kaart sectie">
              <div class="formulier-raster">
                <div class="veld">
                  <span class="veld-label">Bedragen invullen</span>
                  <div class="knoppen" style="justify-content: flex-start; margin: 0">
                    <label class="keuze">
                      <input
                        type="radio"
                        name="per"
                        value="periode"
                        [ngModel]="invoerPer()"
                        (ngModelChange)="wisselInvoer($event)"
                      />
                      Per {{ periodeWoord() }}
                    </label>
                    @if (perioden() > 1) {
                      <label class="keuze">
                        <input
                          type="radio"
                          name="per"
                          value="jaar"
                          [ngModel]="invoerPer()"
                          (ngModelChange)="wisselInvoer($event)"
                        />
                        Per jaar
                      </label>
                    }
                  </div>
                </div>
                <div class="veld">
                  <label for="alle">Zelfde bedrag voor alle eenheden</label>
                  <div class="invoer-met-knop">
                    <input
                      id="alle"
                      class="invoer invoer-bedrag"
                      inputmode="decimal"
                      placeholder="0,00"
                      [(ngModel)]="voorAlle"
                    />
                    <button type="button" class="knop knop-tweede" (click)="vulAlle()">
                      Invullen
                    </button>
                  </div>
                  <span class="hulp">Daarna kunt u afwijkende eenheden apart aanpassen.</span>
                </div>
              </div>
            </div>

            <div class="tabel-houder">
              <table class="tabel">
                <thead>
                  <tr>
                    <th scope="col">Eenheid</th>
                    <th scope="col" class="rechts">Was</th>
                    <th scope="col">Exploitatie {{ perLabel() }}</th>
                    <th scope="col">Reservefonds {{ perLabel() }}</th>
                    <th scope="col" class="rechts">Per jaar</th>
                  </tr>
                </thead>
                <tbody>
                  @for (r of regels(); track r.id) {
                    <tr>
                      <td class="hoofd">
                        {{ r.code }}
                        <div class="zacht klein" style="font-weight: 400">
                          {{ r.eigenaar ?? 'geen eigenaar op de ingangsdatum' }}
                        </div>
                      </td>
                      <td data-label="Was" class="rechts getal zacht">
                        {{ r.vorigJaarCent === null ? '—' : euro(inInvoer(r.vorigJaarCent)) }}
                      </td>
                      <td data-label="Exploitatie">
                        <input
                          class="invoer invoer-bedrag"
                          inputmode="decimal"
                          placeholder="0,00"
                          [attr.aria-label]="'Exploitatie ' + r.code"
                          [name]="'e' + r.id"
                          [(ngModel)]="r.exploitatie"
                          [class.ongeldig]="!geldig(r.exploitatie)"
                        />
                      </td>
                      <td data-label="Reservefonds">
                        <input
                          class="invoer invoer-bedrag"
                          inputmode="decimal"
                          placeholder="0,00"
                          [attr.aria-label]="'Reservefonds ' + r.code"
                          [name]="'r' + r.id"
                          [(ngModel)]="r.reserve"
                          [class.ongeldig]="!geldig(r.reserve)"
                        />
                      </td>
                      <td data-label="Per jaar" class="rechts getal">
                        {{ jaarVan(r) === null ? '—' : euro(jaarVan(r) ?? 0) }}
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
            <p class="zacht klein">
              Het reservefonds is het deel dat opzij wordt gezet voor groot onderhoud. Laat het op 0
              als de VvE dat niet apart bijhoudt.
            </p>
          } @else {
            <div class="melding melding-info">
              <p>
                De bedragen worden berekend uit de begroting van dit boekjaar
                {{
                  d.schema.methode === 'vierkante_meters'
                    ? 'en de oppervlakte van elke eenheid'
                    : 'en de verdeelsleutels'
                }}. Klik op "Bedragen berekenen" na elke wijziging in de begroting.
              </p>
            </div>
            <div class="tabel-houder">
              <table class="tabel">
                <thead>
                  <tr>
                    <th scope="col">Eenheid</th>
                    <th scope="col" class="rechts">Exploitatie per jaar</th>
                    <th scope="col" class="rechts">Reservefonds per jaar</th>
                  </tr>
                </thead>
                <tbody>
                  @for (e of d.eenheden; track e.wooneenheidId) {
                    <tr>
                      <td class="hoofd">{{ e.code }}</td>
                      <td data-label="Exploitatie" class="rechts getal">
                        {{ e.exploitatieCent === null ? '—' : euro(e.exploitatieCent) }}
                      </td>
                      <td data-label="Reservefonds" class="rechts getal">
                        {{ e.reservefondsCent === null ? '—' : euro(e.reservefondsCent) }}
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          }

          <div class="knoppen sectie">
            <button type="button" class="knop knop-tekst" (click)="verwijder()">
              Concept verwijderen
            </button>
            @if (d.schema.methode === 'vast_bedrag') {
              <button type="button" class="knop" [disabled]="bezig()" (click)="slaOp()">
                Opslaan en controleren <vve-icoon naam="pijl-rechts" [maat]="18" />
              </button>
            } @else {
              <button
                type="button"
                class="knop knop-tweede"
                [disabled]="bezig()"
                (click)="bereken()"
              >
                Bedragen berekenen
              </button>
              <button
                type="button"
                class="knop"
                [disabled]="bezig() || !compleet()"
                (click)="stap.set('controle')"
              >
                Controleren <vve-icoon naam="pijl-rechts" [maat]="18" />
              </button>
            }
          </div>
        } @else {
          <!-- ===== Stap 3: controle (en de weergave van een vastgesteld schema) ===== -->
          <div class="raster">
            <div class="kaart">
              <div class="zacht klein">Eenheden met een nota</div>
              <div class="kerncijfer">{{ metNota().length }}</div>
            </div>
            <div class="kaart">
              <div class="zacht klein">Samen per jaar</div>
              <div class="kerncijfer getal">{{ euro(jaarTotaal()) }}</div>
            </div>
            @if (perioden() > 1) {
              <div class="kaart">
                <div class="zacht klein">Samen per {{ periodeWoord() }}</div>
                <div class="kerncijfer getal">{{ euro(periodeTotaal()) }}</div>
              </div>
            }
          </div>

          @if (zonderEigenaar().length > 0) {
            <div class="melding melding-let-op sectie" role="status">
              <p>
                <strong
                  >{{ zonderEigenaar().length }}
                  {{ zonderEigenaar().length === 1 ? 'eenheid heeft' : 'eenheden hebben' }} op
                  {{ datum(d.schema.ingangsdatum) }} geen eigenaar:</strong
                >
                {{ codes(zonderEigenaar()) }}. Daarvoor wordt geen nota gemaakt. Leg eerst de
                eigenaar vast bij <a routerLink="/vve/eenheden">Wooneenheden</a> als dat niet klopt.
              </p>
            </div>
          }

          @if (d.dekking; as k) {
            @if (k.dekkingsverschilCenten > 0) {
              <div class="melding melding-let-op sectie" role="status">
                <p>
                  <strong>Dekkingstekort {{ euro(k.dekkingsverschilCenten) }} per jaar.</strong>
                  De begroting is {{ euro(k.begrotingCenten) }}, de bijdragen brengen
                  {{ euro(k.bijdrageCenten) }} op.
                </p>
              </div>
            } @else if (k.dekkingsverschilCenten < 0) {
              <div class="melding melding-info sectie" role="status">
                <p>
                  De bijdragen brengen {{ euro(-k.dekkingsverschilCenten) }} per jaar meer op dan de
                  begroting ({{ euro(k.begrotingCenten) }}).
                </p>
              </div>
            } @else {
              <div class="melding melding-goed sectie" role="status">
                <p>De bijdragen dekken de begroting precies ({{ euro(k.begrotingCenten) }}).</p>
              </div>
            }
          }

          <div class="tabel-houder sectie">
            <table class="tabel">
              <thead>
                <tr>
                  <th scope="col">Eenheid</th>
                  <th scope="col">Nota naar</th>
                  <th scope="col" class="rechts">Was per {{ periodeWoord() }}</th>
                  <th scope="col" class="rechts">Wordt per {{ periodeWoord() }}</th>
                  <th scope="col" class="rechts">Per jaar</th>
                  <th scope="col" class="rechts">Verschil</th>
                </tr>
              </thead>
              <tbody>
                @for (e of d.eenheden; track e.wooneenheidId) {
                  <tr>
                    <td class="hoofd">{{ e.code }}</td>
                    <td data-label="Nota naar">
                      @if (e.eigenaar) {
                        {{ e.eigenaar }}
                      } @else {
                        <span class="badge badge-let-op">Geen eigenaar</span>
                      }
                    </td>
                    <td data-label="Was" class="rechts getal zacht">
                      {{ e.vorigJaarCent === null ? '—' : euro(perPeriode(e.vorigJaarCent)) }}
                    </td>
                    <td data-label="Wordt" class="rechts getal">
                      {{ euro(perPeriode(nieuwJaar(e))) }}
                    </td>
                    <td data-label="Per jaar" class="rechts getal">{{ euro(nieuwJaar(e)) }}</td>
                    <td
                      data-label="Verschil"
                      class="rechts getal"
                      [class.verschil-op]="verschil(e) > 0"
                      [class.verschil-af]="verschil(e) < 0"
                    >
                      {{ verschilTekst(e) }}
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
          @if (perioden() > 1) {
            <p class="zacht klein">
              Gaat een jaarbedrag niet precies op in {{ perioden() }} delen, dan vallen de losse
              centen in de eerste nota's van het jaar.
            </p>
          }

          @if (!vastgesteld()) {
            <div class="knoppen sectie">
              <button type="button" class="knop knop-tweede" (click)="stap.set('bedragen')">
                Terug naar de bedragen
              </button>
              <button type="button" class="knop" (click)="openBevestiging()">Vaststellen…</button>
            </div>
          } @else {
            <p class="zacht klein sectie">
              Dit schema ligt vast. Veranderen de bijdragen, maak dan een
              <a routerLink="/vve/bijdragen">nieuw bijdrageschema</a> met een latere ingangsdatum;
              nota's die al verstuurd zijn blijven zoals ze zijn.
            </p>
          }
        }
      } @else if (!fout()) {
        <p class="zacht" role="status">Gegevens worden geladen…</p>
      }
    </div>

    <vve-dialoog
      titel="Bijdragen vaststellen"
      [open]="bevestigOpen()"
      (sluiten)="bevestigOpen.set(false)"
    >
      @if (detail(); as d) {
        <vve-fout [fout]="dialoogFout()" />
        <p>U stelt vast:</p>
        <ul>
          <li>
            <strong>{{ metNota().length }} eenheden</strong> krijgen vanaf
            {{ datum(d.schema.ingangsdatum) }} elke {{ periodeWoord() }} een nota,
          </li>
          <li>
            samen <strong>{{ euro(jaarTotaal()) }} per jaar</strong
            >{{
              perioden() > 1
                ? ', ongeveer ' + euro(periodeTotaal()) + ' per ' + periodeWoord()
                : ''
            }}.
          </li>
          @if (zonderEigenaar().length > 0) {
            <li>{{ codes(zonderEigenaar()) }} krijgt geen nota (geen eigenaar).</li>
          }
        </ul>
        <div class="melding melding-let-op">
          <p>
            Dit kan niet ongedaan worden gemaakt. Een latere wijziging wordt een nieuw schema met
            een nieuwe ingangsdatum.
          </p>
        </div>
        <label class="keuze" style="margin-top: 12px">
          <input type="checkbox" [(ngModel)]="gecontroleerd" name="gecontroleerd" />
          Ik heb de bedragen per eenheid gecontroleerd.
        </label>
        <div class="knoppen">
          <button type="button" class="knop knop-tweede" (click)="bevestigOpen.set(false)">
            Annuleren
          </button>
          <button
            type="button"
            class="knop"
            [disabled]="!gecontroleerd || bezig()"
            (click)="vaststellen()"
          >
            Vaststellen
          </button>
        </div>
      }
    </vve-dialoog>
  `,
})
export class BijdrageschemaPage {
  readonly #dienst = inject(BijdragenService);
  readonly #router = inject(Router);
  readonly #cd = inject(ChangeDetectorRef);

  /** Uit de route (`withComponentInputBinding`). */
  readonly id = input.required<string>();

  readonly detail = signal<SchemaDetail | null>(null);
  readonly regels = signal<Regel[]>([]);
  readonly stap = signal<Stap>('bedragen');
  readonly invoerPer = signal<'periode' | 'jaar'>('periode');
  readonly fout = signal<ApiFout | null>(null);
  readonly dialoogFout = signal<ApiFout | null>(null);
  readonly bezig = signal(false);
  readonly bevestigOpen = signal(false);
  readonly gelukt = signal(false);

  voorAlle = '';
  gecontroleerd = false;

  readonly datum = datum;
  readonly euro = euro;
  readonly methodeLabel = methodeLabel;

  readonly vastgesteld = computed(() => this.detail()?.schema.status === 'vastgesteld');
  readonly perioden = computed(() => periodenVan(this.detail()?.schema.periodiciteit ?? 'maand'));
  readonly periodeWoord = computed(
    () => PERIODE_WOORD[this.detail()?.schema.periodiciteit ?? 'maand'],
  );
  readonly perLabel = computed(() =>
    this.invoerPer() === 'jaar' ? 'per jaar' : `per ${this.periodeWoord()}`,
  );
  readonly zonderEigenaar = computed(
    () => this.detail()?.eenheden.filter((e) => e.eigenaar === null) ?? [],
  );
  readonly metNota = computed(
    () => this.detail()?.eenheden.filter((e) => e.eigenaar !== null && this.nieuwJaar(e) > 0) ?? [],
  );
  readonly jaarTotaal = computed(() => this.metNota().reduce((s, e) => s + this.nieuwJaar(e), 0));
  readonly periodeTotaal = computed(() =>
    this.metNota().reduce((s, e) => s + this.perPeriode(this.nieuwJaar(e)), 0),
  );
  readonly compleet = computed(
    () => this.detail()?.eenheden.every((e) => e.exploitatieCent !== null) ?? false,
  );

  constructor() {
    queueMicrotask(() => void this.#laad());
  }

  async #laad(): Promise<void> {
    try {
      const d = await this.#dienst.detail(this.id());
      this.detail.set(d);
      this.#vulRegels(d);
    } catch (e: unknown) {
      this.fout.set(e as ApiFout);
    }
  }

  #vulRegels(d: SchemaDetail): void {
    // Nog niets ingevuld? Neem de bedragen van het vorige schema over als begin.
    const leeg = d.eenheden.every((e) => e.exploitatieCent === null);
    // Per periode invoeren alleen als elk bedrag daar precies in opgaat;
    // anders (€ 400 per jaar in maandnota's) per jaar, zodat er geen cent zoekraakt.
    const n = periodenVan(d.schema.periodiciteit);
    const start = d.eenheden.flatMap((e) =>
      leeg ? [e.vorigJaarCent ?? 0] : [e.exploitatieCent ?? 0, e.reservefondsCent ?? 0],
    );
    this.invoerPer.set(start.every((c) => c % n === 0) ? 'periode' : 'jaar');
    this.regels.set(
      d.eenheden.map((e) => ({
        id: e.wooneenheidId,
        code: e.code,
        eigenaar: e.eigenaar,
        vorigJaarCent: e.vorigJaarCent,
        exploitatie: this.#naarInvoer(leeg ? e.vorigJaarCent : e.exploitatieCent),
        reserve: this.#naarInvoer(
          leeg ? (e.vorigJaarCent === null ? null : 0) : e.reservefondsCent,
        ),
      })),
    );
    this.#cd.markForCheck();
  }

  /** Jaarbedrag → tekst in de gekozen invoereenheid; deelbaarheid bepaalt of per periode kan. */
  #naarInvoer(jaarCent: number | null): string {
    if (jaarCent === null) return '';
    return euroInvoer(this.inInvoer(jaarCent));
  }

  inInvoer(jaarCent: number): number {
    return this.invoerPer() === 'jaar' ? jaarCent : Math.round(jaarCent / this.perioden());
  }

  perPeriode(jaarCent: number): number {
    return eerstePeriode(jaarCent, this.detail()?.schema.periodiciteit ?? 'maand');
  }

  geldig(tekst: string): boolean {
    return tekst.trim() === '' || centenUit(tekst) !== null;
  }

  /** Jaarbedrag van een invoerregel, of null als er (nog) iets ongeldigs staat. */
  jaarVan(r: Regel): number | null {
    const e = r.exploitatie.trim() === '' ? null : centenUit(r.exploitatie);
    const res = r.reserve.trim() === '' ? 0 : centenUit(r.reserve);
    if (e === null || res === null) return null;
    const factor = this.invoerPer() === 'jaar' ? 1 : this.perioden();
    return (e + res) * factor;
  }

  wisselInvoer(per: 'periode' | 'jaar'): void {
    if (per === this.invoerPer()) return;
    const factor = this.perioden();
    if (
      per === 'periode' &&
      this.regels().some((r) =>
        [r.exploitatie, r.reserve].some((t) => (centenUit(t) ?? 0) % factor !== 0),
      )
    ) {
      this.fout.set({
        code: 'invoer',
        melding: `Niet elk jaarbedrag is te delen door ${String(factor)}; vul die bedragen per jaar in.`,
        referentie: null,
        status: 400,
      });
      return;
    }
    this.fout.set(null);
    for (const r of this.regels()) {
      for (const veld of ['exploitatie', 'reserve'] as const) {
        const c = centenUit(r[veld]);
        if (c === null) continue;
        r[veld] = euroInvoer(per === 'jaar' ? c * factor : Math.round(c / factor));
      }
    }
    this.invoerPer.set(per);
  }

  vulAlle(): void {
    const c = centenUit(this.voorAlle);
    if (c === null) return;
    for (const r of this.regels()) {
      r.exploitatie = euroInvoer(c);
      if (r.reserve.trim() === '') r.reserve = '0,00';
    }
    this.regels.set([...this.regels()]);
  }

  nieuwJaar(e: EenheidVergelijking): number {
    return (e.exploitatieCent ?? 0) + (e.reservefondsCent ?? 0);
  }

  verschil(e: EenheidVergelijking): number {
    return e.vorigJaarCent === null ? 0 : this.nieuwJaar(e) - e.vorigJaarCent;
  }

  verschilTekst(e: EenheidVergelijking): string {
    if (e.vorigJaarCent === null) return 'nieuw';
    const v = this.verschil(e);
    if (v === 0) return 'gelijk';
    const teken = v > 0 ? '+' : '−';
    const pct =
      e.vorigJaarCent === 0
        ? ''
        : ` (${teken}${((Math.abs(v) / e.vorigJaarCent) * 100).toFixed(1).replace('.', ',')}%)`;
    return `${teken}${euro(Math.abs(v))} per jaar${pct}`;
  }

  codes(lijst: readonly EenheidVergelijking[]): string {
    return lijst.map((e) => e.code).join(', ');
  }

  async slaOp(): Promise<void> {
    const factor = this.invoerPer() === 'jaar' ? 1 : this.perioden();
    const fout: string[] = [];
    const regels = this.regels().map((r) => {
      const e = centenUit(r.exploitatie);
      const res = r.reserve.trim() === '' ? 0 : centenUit(r.reserve);
      if (e === null || res === null) fout.push(r.code);
      return {
        wooneenheidId: r.id,
        exploitatieCent: (e ?? 0) * factor,
        reservefondsCent: (res ?? 0) * factor,
      };
    });
    if (fout.length > 0) {
      this.fout.set({
        code: 'invoer',
        melding: `Vul een geldig bedrag in voor ${fout.join(', ')} (0 mag ook).`,
        referentie: null,
        status: 400,
      });
      return;
    }
    await this.#doe(async () => {
      await this.#dienst.zetVasteBedragen(this.id(), regels);
      this.detail.set(await this.#dienst.detail(this.id()));
      this.stap.set('controle');
    });
  }

  async bereken(): Promise<void> {
    await this.#doe(async () => {
      await this.#dienst.herbereken(this.id());
      this.detail.set(await this.#dienst.detail(this.id()));
    });
  }

  openBevestiging(): void {
    this.gecontroleerd = false;
    this.dialoogFout.set(null);
    this.bevestigOpen.set(true);
  }

  async vaststellen(): Promise<void> {
    this.bezig.set(true);
    try {
      await this.#dienst.vaststellen(this.id());
      this.bevestigOpen.set(false);
      this.detail.set(await this.#dienst.detail(this.id()));
      this.gelukt.set(true);
    } catch (e: unknown) {
      this.dialoogFout.set(e as ApiFout);
    } finally {
      this.bezig.set(false);
    }
  }

  async verwijder(): Promise<void> {
    if (!confirm('Dit concept verwijderen? De ingevulde bedragen gaan verloren.')) return;
    await this.#doe(async () => {
      await this.#dienst.verwijder(this.id());
      await this.#router.navigate(['/vve/bijdragen']);
    });
  }

  async #doe(werk: () => Promise<void>): Promise<void> {
    this.bezig.set(true);
    this.fout.set(null);
    try {
      await werk();
    } catch (e: unknown) {
      this.fout.set(e as ApiFout);
    } finally {
      this.bezig.set(false);
    }
  }
}
