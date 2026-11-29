/**
 * De schil om alle schermen na het inloggen: kop met VvE-keuze en een vaste
 * navigatie. Op de laptop een zijbalk, op de telefoon een tabbalk onderin —
 * dezelfde items, zodat iemand op beide apparaten op dezelfde plek zoekt.
 *
 * Wat in het menu staat komt uit `navigatie()` in `start-route.ts`, dezelfde
 * regels die de routebewaking toepast. Een item dat iemand ziet, kan hij dus
 * ook openen.
 */
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';

import { AuthService } from '../kern/auth.service.js';
import { kiesVve, navigatie, rolLabel, startRoute, vvesMetRollen } from '../kern/start-route.js';
import { IcoonComponent } from '../ui/icoon.component.js';

@Component({
  selector: 'vve-schil',
  standalone: true,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, IcoonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a class="naar-inhoud" href="#inhoud">Naar de inhoud</a>

    <header class="kop">
      <a routerLink="/" class="merk" aria-label="Naar het startscherm">
        <vve-icoon naam="logo" [maat]="24" />
        <span class="merk-naam">VvE-portaal</span>
      </a>

      @if (vves().length > 1) {
        <label class="vve-keuze">
          <span class="visueel-verborgen">Actieve VvE</span>
          <select class="invoer" [value]="actief()?.vveId ?? ''" (change)="wissel($event)">
            @for (v of vves(); track v.vveId) {
              <option [value]="v.vveId">{{ v.naam }}</option>
            }
          </select>
        </label>
      } @else if (actief(); as a) {
        <div class="vve-naam">{{ a.naam }}</div>
      } @else {
        <div class="vve-naam alleen-mobiel">VvE-portaal</div>
      }

      <div class="gebruiker">
        <span class="gebruiker-naam">{{ profiel()?.naam }}</span>
        @if (rollen(); as r) {
          <span class="zacht klein">{{ r }}</span>
        }
      </div>
    </header>

    <nav class="zijbalk" aria-label="Hoofdmenu">
      <ul>
        @for (item of items(); track item.pad) {
          <li>
            <a
              [routerLink]="item.pad"
              routerLinkActive="actief"
              [routerLinkActiveOptions]="{ exact: item.exact }"
              ariaCurrentWhenActive="page"
            >
              <vve-icoon [naam]="item.icoon" />
              <span class="lang">{{ item.label }}</span>
              <span class="kort" aria-hidden="true">{{ item.kort ?? item.label }}</span>
            </a>
          </li>
        }
      </ul>
      <button type="button" class="uitloggen" (click)="uitloggen()" [disabled]="bezig()">
        <vve-icoon naam="uitloggen" />
        <span>Uitloggen</span>
      </button>
    </nav>

    <main id="inhoud" class="inhoud" tabindex="-1">
      @if (archief()) {
        <div class="pagina" style="padding-bottom: 0">
          <div class="melding melding-let-op" role="status">
            <p>
              <strong>{{ actief()?.naam }} is gearchiveerd.</strong> U kunt gegevens bekijken, maar
              niets meer wijzigen. Neem contact op met de applicatiebeheerder om hem weer actief te
              maken.
            </p>
          </div>
        </div>
      }
      <router-outlet />
    </main>
  `,
  styles: [
    `
      :host {
        display: block;
        min-height: 100dvh;
      }
      .naar-inhoud {
        position: absolute;
        left: -9999px;
        top: 8px;
        z-index: 100;
        background: var(--kaart);
        padding: 8px 12px;
      }
      .naar-inhoud:focus {
        left: 8px;
      }

      .kop {
        position: sticky;
        top: 0;
        z-index: 20;
        display: flex;
        align-items: center;
        gap: 12px;
        height: var(--kop-hoogte);
        padding: 0 16px;
        background: var(--kaart);
        border-bottom: 1px solid var(--rand);
      }
      .merk {
        display: flex;
        align-items: center;
        gap: 8px;
        color: var(--merk);
        font-weight: 700;
        text-decoration: none;
        flex: none;
      }
      .vve-keuze {
        flex: 1;
        min-width: 0;
        max-width: 320px;
      }
      .vve-keuze select {
        min-height: 38px;
        padding: 6px 10px;
        font-weight: 600;
      }
      .vve-naam {
        flex: 1;
        min-width: 0;
        font-weight: 600;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .gebruiker {
        margin-left: auto;
        display: none;
        flex-direction: column;
        align-items: flex-end;
        line-height: 1.2;
        text-align: right;
      }
      .gebruiker-naam {
        font-weight: 600;
      }

      /* Telefoon: tabbalk onderin. */
      .zijbalk {
        position: fixed;
        inset: auto 0 0 0;
        z-index: 20;
        height: calc(var(--tabbalk-hoogte) + env(safe-area-inset-bottom));
        padding-bottom: env(safe-area-inset-bottom);
        background: var(--kaart);
        border-top: 1px solid var(--rand);
      }
      .zijbalk ul {
        display: flex;
        height: 100%;
        margin: 0;
        padding: 0;
        list-style: none;
      }
      .zijbalk li {
        flex: 1;
        min-width: 0;
      }
      .zijbalk a {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 2px;
        height: 100%;
        font-size: 0.75rem;
        font-weight: 600;
        color: var(--tekst-zacht);
        text-decoration: none;
        text-align: center;
      }
      .zijbalk a span {
        max-width: 100%;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        padding: 0 2px;
      }
      .zijbalk a.actief {
        color: var(--merk);
      }
      /* Op de telefoon de korte naam; de lange blijft voor schermlezers. */
      .zijbalk a span.lang {
        position: absolute;
        width: 1px;
        height: 1px;
        overflow: hidden;
        clip: rect(0 0 0 0);
      }
      .uitloggen {
        display: none;
      }
      .inhoud {
        padding-bottom: calc(var(--tabbalk-hoogte) + env(safe-area-inset-bottom) + 8px);
        outline: none;
      }
      .merk-naam {
        display: none;
      }

      @media (min-width: 600px) {
        .alleen-mobiel {
          visibility: hidden;
        }
        .merk-naam,
        .gebruiker {
          display: flex;
        }
      }

      /* Laptop: vaste zijbalk links. */
      @media (min-width: 900px) {
        .zijbalk a span.lang {
          position: static;
          width: auto;
          height: auto;
          overflow: visible;
          clip: auto;
        }
        .zijbalk a span.kort {
          display: none;
        }
        .kop {
          padding-left: 20px;
        }
        .merk {
          width: calc(var(--zijbalk-breedte) - 20px);
        }
        .zijbalk {
          inset: var(--kop-hoogte) auto 0 0;
          width: var(--zijbalk-breedte);
          height: auto;
          padding: 16px 12px;
          border-top: 0;
          border-right: 1px solid var(--rand);
          display: flex;
          flex-direction: column;
        }
        .zijbalk ul {
          flex-direction: column;
          gap: 2px;
          height: auto;
        }
        .zijbalk a {
          flex-direction: row;
          justify-content: flex-start;
          gap: 12px;
          height: 44px;
          padding: 0 12px;
          border-radius: var(--radius-klein);
          font-size: 0.9375rem;
          color: var(--tekst);
        }
        .zijbalk a:hover {
          background: var(--kaart-zacht);
        }
        .zijbalk a.actief {
          background: var(--merk-zacht);
          color: var(--merk);
        }
        .uitloggen {
          display: flex;
          align-items: center;
          gap: 12px;
          margin-top: auto;
          height: 44px;
          padding: 0 12px;
          border: 0;
          border-radius: var(--radius-klein);
          background: transparent;
          color: var(--tekst-zacht);
          font: inherit;
          font-size: 0.9375rem;
          font-weight: 600;
          cursor: pointer;
        }
        .uitloggen:hover {
          background: var(--kaart-zacht);
          color: var(--tekst);
        }
        .inhoud {
          margin-left: var(--zijbalk-breedte);
          padding-bottom: 0;
        }
      }
    `,
  ],
})
export class SchilComponent {
  readonly #auth = inject(AuthService);
  readonly #router = inject(Router);

  readonly profiel = this.#auth.profiel;
  readonly vves = computed(() => vvesMetRollen(this.profiel()?.vves ?? []));
  readonly actief = computed(() => kiesVve(this.vves(), this.#auth.actieveVveId()));
  readonly items = computed(() => navigatie(this.profiel(), this.actief()));
  readonly rollen = computed(() => {
    const delen = (this.actief()?.rollen ?? []).map(rolLabel);
    if (this.profiel()?.isApplicatiebeheerder === true) delen.unshift('Applicatiebeheerder');
    return delen.join(' · ');
  });
  readonly archief = computed(() => this.actief()?.status === 'gearchiveerd');
  readonly bezig = signal(false);

  /**
   * Wisselt van VvE en gaat naar het startscherm dat in díé VvE bij iemand
   * past — een beheerder in de ene en eigenaar in de andere VvE hoort niet op
   * een beheerscherm te blijven staan.
   */
  async wissel(gebeurtenis: Event): Promise<void> {
    const vveId = (gebeurtenis.target as HTMLSelectElement).value;
    const doel = this.vves().find((v) => v.vveId === vveId);
    if (doel === undefined) return;
    const pad = doel.bestuur ? '/vve' : doel.portaal ? '/portaal' : startRoute(this.profiel());
    await this.#router.navigate([pad], { queryParams: { vve: vveId } });
  }

  async uitloggen(): Promise<void> {
    this.bezig.set(true);
    try {
      await this.#auth.uitloggen();
    } finally {
      this.bezig.set(false);
      await this.#router.navigate(['/inloggen']);
    }
  }
}
