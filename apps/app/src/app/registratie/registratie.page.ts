/**
 * Registratiescherm — blok V04 (AC2.2, §3.3).
 *
 * De landingspagina van de uitnodigingslink (`/registratie?token=…`):
 * het token zit in de URL, de persoon kiest hier zijn wachtwoord. Het
 * access-token dat de registratie oplevert wordt bewust NIET in de sessie
 * gezet — de gebruiker logt daarna gewoon in; zo blijft het inlogpad één
 * pad (§7.6) en kan een gedeelde computer niet half-ingedragen achterblijven.
 */
import { HttpClient } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';

import type { ApiFout } from '../kern/fout.js';
import { API_BASIS } from '../kern/tokens.js';
import { FoutMeldingComponent } from '../ui/fout-melding.component.js';
import { IcoonComponent } from '../ui/icoon.component.js';

const MINIMUM = 12;

@Component({
  selector: 'vve-registratie',
  standalone: true,
  imports: [FormsModule, RouterLink, FoutMeldingComponent, IcoonComponent],
  template: `
    <main class="los-scherm">
      <div class="los-kaart">
        <div class="los-merk"><vve-icoon naam="logo" [maat]="28" /> VvE-portaal</div>
        <div class="kaart">
          @if (gelukt()) {
            <h1>Uw account is ingesteld</h1>
            <p>U kunt nu inloggen met het wachtwoord dat u zojuist heeft gekozen.</p>
            <a class="knop knop-breed" routerLink="/inloggen">Naar inloggen</a>
          } @else {
            <h1>Account instellen</h1>
            <p class="zacht">Kies een wachtwoord om uw account te activeren.</p>
            @if (token() === '') {
              <div class="melding melding-let-op" role="alert">
                <p>Deze link is onvolledig. Gebruik de link uit uw uitnodigingsmail.</p>
              </div>
            }
            <vve-fout [fout]="fout()" />
            <form class="formulier" (ngSubmit)="registreer()">
              <div class="veld">
                <label for="wachtwoord">Nieuw wachtwoord</label>
                <input
                  id="wachtwoord"
                  class="invoer"
                  type="password"
                  name="wachtwoord"
                  autocomplete="new-password"
                  required
                  [attr.minlength]="minimum"
                  aria-describedby="wachtwoord-hulp"
                  [(ngModel)]="wachtwoord"
                />
                <span id="wachtwoord-hulp" class="hulp">
                  Minimaal {{ minimum }} tekens.
                  @if (wachtwoord.length > 0 && wachtwoord.length < minimum) {
                    Nog {{ minimum - wachtwoord.length }} te gaan.
                  }
                </span>
              </div>
              <button
                class="knop knop-breed"
                type="submit"
                [disabled]="bezig() || token() === '' || wachtwoord.length < minimum"
              >
                Wachtwoord instellen
              </button>
            </form>
          }
        </div>
      </div>
    </main>
  `,
})
export class RegistratiePage {
  readonly #route = inject(ActivatedRoute);
  readonly #http = inject(HttpClient);
  readonly #basis = inject(API_BASIS);

  readonly minimum = MINIMUM;
  readonly token = signal('');
  readonly gelukt = signal(false);
  readonly fout = signal<ApiFout | null>(null);
  readonly bezig = signal(false);
  wachtwoord = '';

  constructor() {
    this.token.set(this.#route.snapshot.queryParamMap.get('token') ?? '');
  }

  async registreer(): Promise<void> {
    if (this.wachtwoord.length < MINIMUM || this.token() === '') return;
    this.bezig.set(true);
    this.fout.set(null);
    try {
      await firstValueFrom(
        this.#http.post(`${this.#basis}/registratie`, {
          token: this.token(),
          wachtwoord: this.wachtwoord,
        }),
      );
      this.wachtwoord = '';
      this.gelukt.set(true);
    } catch (e) {
      this.fout.set(e as ApiFout);
    } finally {
      this.bezig.set(false);
    }
  }
}
