/** Paginatitels: "Wooneenheden · VvE-portaal", zodat tabbladen en geschiedenis leesbaar zijn. */
import { Injectable, inject } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { type RouterStateSnapshot, TitleStrategy } from '@angular/router';

@Injectable({ providedIn: 'root' })
export class VveTitels extends TitleStrategy {
  readonly #titel = inject(Title);

  override updateTitle(staat: RouterStateSnapshot): void {
    const titel = this.buildTitle(staat);
    this.#titel.setTitle(titel === undefined ? 'VvE-portaal' : `${titel} · VvE-portaal`);
  }
}
