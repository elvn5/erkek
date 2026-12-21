import { Component, inject, input, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService, apiError } from '@erkek/shared';
import { Button } from 'primeng/button';
import { Card } from 'primeng/card';
import { InputText } from 'primeng/inputtext';
import { Message } from 'primeng/message';
import { Password } from 'primeng/password';

@Component({
  selector: 'adm-login',
  imports: [ReactiveFormsModule, Card, InputText, Password, Button, Message],
  template: `
    <div class="login-page">
      <p-card styleClass="login-card">
        <ng-template #title>
          <div class="login-title"><i class="pi pi-shield"></i> Admin panel</div>
        </ng-template>
        <form class="stack" [formGroup]="form" (ngSubmit)="submit()">
          <div class="field">
            <label for="email">Email</label>
            <input pInputText id="email" type="email" formControlName="email" autocomplete="username" fluid />
          </div>
          <div class="field">
            <label for="password">Password</label>
            <p-password
              inputId="password"
              formControlName="password"
              [feedback]="false"
              [toggleMask]="true"
              autocomplete="current-password"
              [fluid]="true"
            />
          </div>
          @if (error()) {
            <p-message severity="error" [text]="error()" />
          }
          <p-button
            type="submit"
            label="Sign in"
            icon="pi pi-sign-in"
            [loading]="busy()"
            [disabled]="form.invalid"
            [fluid]="true"
          />
        </form>
      </p-card>
    </div>
  `,
})
export class LoginPage {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  readonly returnUrl = input<string>('/');
  readonly busy = signal(false);
  readonly error = signal('');
  readonly form = inject(FormBuilder).nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', Validators.required],
  });

  submit(): void {
    if (this.form.invalid || this.busy()) return;
    const { email, password } = this.form.getRawValue();
    this.busy.set(true);
    this.error.set('');
    this.auth.login(email, password).subscribe({
      next: (r) => {
        if (r.user.role !== 'admin') {
          this.auth.logout();
          this.error.set('This account is not an administrator');
          this.busy.set(false);
          return;
        }
        this.router.navigateByUrl(this.returnUrl() || '/');
      },
      error: (e) => {
        this.error.set(apiError(e));
        this.busy.set(false);
      },
    });
  }
}
