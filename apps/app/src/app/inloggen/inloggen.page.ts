import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';

import { AuthService } from '../kern/auth.service.js';
import type { ApiFout } from '../kern/fout.js';
import { startRoute } from '../kern/start-route.js';
import { FoutMeldingComponent } from '../ui/fout-melding.component.js';
import { IcoonComponent } from '../ui/icoon.component.js';

@Component({
  selector: 'vve-inloggen',
  standalone: true,
  imports: [FormsModule, FoutMeldingComponent, IcoonComponent],
  template: `
    <main class="los-scherm">
      <div class="los-kaart">
        <div class="los-merk"><vve-icoon naam="logo" [maat]="28" /> VvE-portaal</div>
        <div class="kaart">
          <h1>Inloggen</h1>
          <p class="zacht">Voor eigenaren en bestuur van uw Vereniging van Eigenaren.</p>
          <vve-fout [fout]="fout()" />
          <form class="formulier" (ngSubmit)="verstuur()">
            <div class="veld">
              <label for="email">E-mailadres</label>
              <input
                id="email"
                class="invoer"
                type="email"
                name="email"
                autocomplete="username"
                inputmode="email"
                required
                [(ngModel)]="email"
              />
            </div>
            <div class="veld">
              <label for="wachtwoord">Wachtwoord</label>
              <input
                id="wachtwoord"
                class="invoer"
                type="password"
                name="wachtwoord"
                autocomplete="current-password"
                required
                [(ngModel)]="wachtwoord"
              />
            </div>
            <button class="knop knop-breed" type="submit" [disabled]="bezig()">
              {{ bezig() ? 'Bezig…' : 'Inloggen' }}
            </button>
          </form>
        </div>
        <p class="zacht klein" style="text-align: center; margin-top: 16px">
          Wachtwoord vergeten? Neem contact op met de beheerder van uw VvE.
        </p>
      </div>
    </main>
  `,
})
export class InloggenPage {
  readonly #auth = inject(AuthService);
  readonly #router = inject(Router);

  email = '';
  wachtwoord = '';
  readonly bezig = signal(false);
  readonly fout = signal<ApiFout | null>(null);

  async verstuur(): Promise<void> {
    this.bezig.set(true);
    this.fout.set(null);
    try {
      await this.#auth.inloggen(this.email, this.wachtwoord);
      // Het wachtwoord blijft niet in het component hangen.
      this.wachtwoord = '';
      if (this.#auth.mfaVereist()) {
        await this.#router.navigate(['/mfa']);
        return;
      }
      // Waar iemand terechtkomt hangt af van zijn rol.
      await this.#router.navigate([startRoute(await this.#auth.laadProfiel())]);
    } catch (fout: unknown) {
      this.fout.set(fout as ApiFout);
    } finally {
      this.bezig.set(false);
    }
  }
}
