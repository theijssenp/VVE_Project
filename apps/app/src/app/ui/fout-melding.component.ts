/**
 * Eén manier om een API-fout te tonen (spec §8.2): de melding van de server,
 * met de referentie erbij zodat support hem in het log kan terugvinden.
 * `role="alert"` laat een schermlezer hem direct voorlezen.
 */
import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import type { ApiFout } from '../kern/fout.js';

@Component({
  selector: 'vve-fout',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (fout(); as f) {
      <div class="melding melding-fout" role="alert">
        <div>
          <p>{{ f.melding }}</p>
          @if (f.referentie) {
            <p class="klein">
              Referentie: <span class="mono">{{ f.referentie }}</span>
            </p>
          }
        </div>
      </div>
    }
  `,
})
export class FoutMeldingComponent {
  readonly fout = input<ApiFout | null>(null);
}
