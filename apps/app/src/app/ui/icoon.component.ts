/**
 * Kleine set lijniconen, inline SVG — geen icoonfont of externe bundel nodig.
 * Decoratief (`aria-hidden`): elk icoon staat naast een tekst die het zegt.
 */
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

export type IcoonNaam =
  | 'huis'
  | 'gebouw'
  | 'eenheden'
  | 'persoon'
  | 'schild'
  | 'beheer'
  | 'uitloggen'
  | 'plus'
  | 'euro'
  | 'document'
  | 'sluiten'
  | 'kopieer'
  | 'pijl-rechts'
  | 'logo';

const PADEN: Record<IcoonNaam, string> = {
  huis: 'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z',
  gebouw:
    'M4 21V4a1 1 0 0 1 1-1h9a1 1 0 0 1 1 1v17M15 9h4a1 1 0 0 1 1 1v11M2 21h20M8 7h3M8 11h3M8 15h3',
  eenheden: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  persoon: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0',
  schild: 'M12 3 4 6v6c0 4.5 3.4 8.3 8 9 4.6-.7 8-4.5 8-9V6zM9 12l2 2 4-4',
  beheer: 'M4 6h16M4 12h16M4 18h16M8 4v4M16 10v4M11 16v4',
  uitloggen: 'M15 4h4a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-4M10 17l5-5-5-5M15 12H3',
  plus: 'M12 5v14M5 12h14',
  document: 'M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6',
  euro: 'M18 6.5A7 7 0 1 0 18 17.5M4 10h10M4 14h10',
  sluiten: 'M6 6l12 12M18 6 6 18',
  kopieer: 'M9 9h10v12H9zM5 15H4V3h11v1',
  'pijl-rechts': 'M5 12h14M13 6l6 6-6 6',
  logo: 'M3 11 12 4l9 7M5 9.5V20h14V9.5M10 20v-5h4v5',
};

@Component({
  selector: 'vve-icoon',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<svg
    [attr.width]="maat()"
    [attr.height]="maat()"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="2"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
    focusable="false"
  >
    <path [attr.d]="pad()" />
  </svg>`,
  styles: [':host{display:inline-flex;flex:none}'],
})
export class IcoonComponent {
  readonly naam = input.required<IcoonNaam>();
  readonly maat = input(20);
  readonly pad = computed(() => PADEN[this.naam()]);
}
