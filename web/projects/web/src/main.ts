import { mergeApplicationConfig } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { App } from './app/app';
import { appConfig, hydrationConfig } from './app/app.config';

/** Mirrors AuthService's storage key: a saved session means the page was rendered for someone else. */
function signedIn(): boolean {
  try {
    return !!localStorage.getItem('erkek.auth');
  } catch {
    return false;
  }
}

const config = signedIn() ? appConfig : mergeApplicationConfig(appConfig, hydrationConfig);
bootstrapApplication(App, config).catch((err) => console.error(err));
