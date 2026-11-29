/**
 * Een geheim dat precies één keer in beeld komt: een uitgereikt wachtwoord,
 * een TOTP-sleutel, herstelcodes. Nergens opgeslagen — de server bewaart
 * alleen een hash of versleutelde vorm. Wie het blok sluit, is het kwijt.
 */
import { ChangeDetectionStrategy, Component, input, output, signal } from '@angular/core';

import { IcoonComponent } from './icoon.component.js';

@Component({
  selector: 'vve-geheim',
  standalone: true,
  imports: [IcoonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="geheim-blok" role="status">
      <h2>{{ titel() }}</h2>
      <ng-content />
      @for (r of regels(); track r.label) {
        <div class="veld-label">{{ r.label }}</div>
        <div class="geheim">{{ r.waarde }}</div>
      }
      <div class="knoppen">
        <button type="button" class="knop knop-tweede knop-klein" (click)="kopieer()">
          <vve-icoon naam="kopieer" [maat]="16" />
          {{ gekopieerd() ? 'Gekopieerd' : 'Kopieer' }}
        </button>
        <button type="button" class="knop knop-tekst knop-klein" (click)="sluiten.emit()">
          Ik heb het genoteerd
        </button>
      </div>
    </div>
  `,
})
export class GeheimComponent {
  readonly titel = input.required<string>();
  readonly regels = input.required<readonly { label: string; waarde: string }[]>();
  readonly sluiten = output();
  readonly gekopieerd = signal(false);

  async kopieer(): Promise<void> {
    const tekst = this.regels()
      .map((r) => `${r.label}: ${r.waarde}`)
      .join('\n');
    try {
      await navigator.clipboard.writeText(tekst);
      this.gekopieerd.set(true);
    } catch {
      // Kopiëren mag mislukken (geen toestemming); de tekst staat in beeld.
    }
  }
}
