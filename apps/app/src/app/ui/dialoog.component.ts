/**
 * Modale dialoog op basis van het native `<dialog>`-element: focusvangst,
 * Escape-om-te-sluiten en de achtergrond komen dan van de browser zelf.
 * Op de telefoon schuift hij als blad van onderen op (zie styles.css).
 */
import {
  ChangeDetectionStrategy,
  Component,
  type ElementRef,
  effect,
  input,
  output,
  viewChild,
} from '@angular/core';

import { IcoonComponent } from './icoon.component.js';

@Component({
  selector: 'vve-dialoog',
  standalone: true,
  imports: [IcoonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <dialog #venster class="dialoog" [attr.aria-label]="titel()" (close)="sluiten.emit()">
      <div class="dialoog-kop">
        <h2>{{ titel() }}</h2>
        <button type="button" class="knop knop-tekst" (click)="venster.close()">
          <vve-icoon naam="sluiten" />
          <span class="visueel-verborgen">Sluiten</span>
        </button>
      </div>
      <div class="dialoog-inhoud">
        @if (open()) {
          <ng-content />
        }
      </div>
    </dialog>
  `,
})
export class DialoogComponent {
  readonly titel = input.required<string>();
  readonly open = input(false);
  readonly sluiten = output();

  private readonly venster = viewChild.required<ElementRef<HTMLDialogElement>>('venster');

  constructor() {
    effect(() => {
      const venster = this.venster().nativeElement;
      if (this.open() && !venster.open) venster.showModal();
      if (!this.open() && venster.open) venster.close();
    });
  }
}
