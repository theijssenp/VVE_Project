import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';

import { AuthService } from '../kern/auth.service.js';
import type { ApiFout } from '../kern/fout.js';
import { startRoute } from '../kern/start-route.js';
import { FoutMeldingComponent } from '../ui/fout-melding.component.js';
import { IcoonComponent } from '../ui/icoon.component.js';

@Component({
  selector: 'vve-mfa',
  standalone: true,
  imports: [FormsModule, FoutMeldingComponent, IcoonComponent],
  template: `
    <main class="los-scherm">
      <div class="los-kaart">
        <div class="los-merk"><vve-icoon naam="logo" [maat]="28" /> VvE-portaal</div>
        <div class="kaart">
          <h1>Tweede factor</h1>
          <p class="zacht">
            @if (herstelmodus()) {
              Voer een van uw herstelcodes in. Elke code werkt één keer.
            } @else {
              Voer de zescijferige code uit uw authenticator-app in.
            }
          </p>
          <vve-fout [fout]="fout()" />
          <form class="formulier" (ngSubmit)="verstuur()">
            <div class="veld">
              <label for="code">{{ herstelmodus() ? 'Herstelcode' : 'Code' }}</label>
              <input
                id="code"
                class="invoer mono"
                name="code"
                autocomplete="one-time-code"
                required
                [attr.inputmode]="herstelmodus() ? 'text' : 'numeric'"
                [attr.maxlength]="herstelmodus() ? 32 : 6"
                [(ngModel)]="code"
              />
            </div>
            <button class="knop knop-breed" type="submit" [disabled]="bezig()">Bevestigen</button>
          </form>
          <!--
            Wie zijn telefoon kwijt is, komt er anders niet meer in. De
            herstelcodes zijn bij het instellen één keer getoond.
          -->
          <button
            type="button"
            class="knop knop-tekst knop-breed"
            style="margin-top: 8px"
            (click)="wisselSoort()"
          >
            {{ herstelmodus() ? 'Toch een code uit de app' : 'Ik gebruik een herstelcode' }}
          </button>
        </div>
      </div>
    </main>
  `,
})
export class MfaPage {
  readonly #auth = inject(AuthService);
  readonly #router = inject(Router);

  code = '';
  readonly herstelmodus = signal(false);
  readonly bezig = signal(false);
  readonly fout = signal<ApiFout | null>(null);

  wisselSoort(): void {
    this.herstelmodus.update((aan) => !aan);
    this.code = '';
    this.fout.set(null);
  }

  async verstuur(): Promise<void> {
    this.bezig.set(true);
    this.fout.set(null);
    try {
      await this.#auth.verifieerTweedeFactor(
        this.code.trim(),
        this.herstelmodus() ? 'herstelcode' : 'code',
      );
      this.code = '';
      await this.#router.navigate([startRoute(await this.#auth.laadProfiel())]);
    } catch (fout: unknown) {
      this.fout.set(fout as ApiFout);
    } finally {
      this.bezig.set(false);
    }
  }
}
