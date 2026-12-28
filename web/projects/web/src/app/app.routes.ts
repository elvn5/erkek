import { Routes } from '@angular/router';
import { authGuard, guestGuard } from '@erkek/shared';
import { Message } from './core/i18n/messages';
import { AuthLayout } from './layout/auth-layout';
import { Shell } from './layout/shell';

/** Checks that a route's title has translations; TranslatedTitle shows it. */
const title = (message: Message) => message;

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'home' },
  // Signed-out pages.
  {
    path: '',
    component: AuthLayout,
    children: [
      {
        path: 'login',
        loadComponent: () => import('./pages/auth').then((m) => m.LoginPage),
        canActivate: [guestGuard],
        title: title('Sign in'),
      },
      {
        path: 'register',
        loadComponent: () => import('./pages/auth').then((m) => m.RegisterPage),
        canActivate: [guestGuard],
        title: title('Create account'),
      },
      {
        path: 'forgot-password',
        loadComponent: () => import('./pages/auth').then((m) => m.ForgotPasswordPage),
        title: title('Forgot password'),
      },
      {
        path: 'reset-password',
        loadComponent: () => import('./pages/auth').then((m) => m.ResetPasswordPage),
        title: title('Reset password'),
      },
      {
        path: 'verify-email',
        loadComponent: () => import('./pages/auth').then((m) => m.VerifyEmailPage),
        title: title('Verify email'),
      },
    ],
  },

  // The quest path takes the whole screen, without the app's columns.
  {
    path: 'quests',
    loadComponent: () => import('./pages/quests').then((m) => m.QuestsPage),
    canActivate: [authGuard],
    title: title('Quests'),
  },

  // So do the animated exercises.
  {
    path: 'level-up/body',
    loadComponent: () => import('./pages/body-training').then((m) => m.BodyTrainingPage),
    canActivate: [authGuard],
    title: title('Body training'),
    data: { exercise: 'push-ups' },
  },
  {
    path: 'level-up/squats',
    loadComponent: () => import('./pages/body-training').then((m) => m.BodyTrainingPage),
    canActivate: [authGuard],
    title: title('Body training'),
    data: { exercise: 'squats' },
  },
  {
    path: 'level-up/plank',
    loadComponent: () => import('./pages/body-training').then((m) => m.BodyTrainingPage),
    canActivate: [authGuard],
    title: title('Body training'),
    data: { exercise: 'plank' },
  },
  {
    path: 'level-up/pike-push-ups',
    loadComponent: () => import('./pages/body-training').then((m) => m.BodyTrainingPage),
    canActivate: [authGuard],
    title: title('Body training'),
    data: { exercise: 'pike-push-ups' },
  },
  {
    path: 'level-up/handstand-push-ups',
    loadComponent: () => import('./pages/body-training').then((m) => m.BodyTrainingPage),
    canActivate: [authGuard],
    title: title('Body training'),
    data: { exercise: 'handstand-push-ups' },
  },
  {
    path: 'level-up/side-plank-raises',
    loadComponent: () => import('./pages/body-training').then((m) => m.BodyTrainingPage),
    canActivate: [authGuard],
    title: title('Body training'),
    data: { exercise: 'side-plank-raises' },
  },
  {
    path: 'level-up/neck-curls',
    loadComponent: () => import('./pages/body-training').then((m) => m.BodyTrainingPage),
    canActivate: [authGuard],
    title: title('Body training'),
    data: { exercise: 'neck-curls' },
  },
  {
    path: 'level-up/neck-extensions',
    loadComponent: () => import('./pages/body-training').then((m) => m.BodyTrainingPage),
    canActivate: [authGuard],
    title: title('Body training'),
    data: { exercise: 'neck-extensions' },
  },

  // The story editor takes the whole screen too: /write is a new story, /write/:id edits one.
  {
    path: 'write',
    loadComponent: () => import('./pages/write').then((m) => m.WritePage),
    canActivate: [authGuard],
    title: title('Write a story'),
  },
  {
    path: 'write/:id',
    loadComponent: () => import('./pages/write').then((m) => m.WritePage),
    canActivate: [authGuard],
    title: title('Edit story'),
  },

  // The app. Home, About, stories and profiles are public (all but Home server-rendered for search engines,
  // see app.routes.server.ts); every other page needs an account.
  {
    path: '',
    component: Shell,
    children: [
      {
        path: 'home',
        loadComponent: () => import('./pages/home').then((m) => m.HomePage),
        title: title('Home'),
      },
      {
        path: 'explore',
        canActivate: [authGuard],
        loadComponent: () => import('./pages/explore').then((m) => m.ExplorePage),
        title: title('Explore'),
      },
      {
        path: 'notifications',
        canActivate: [authGuard],
        loadComponent: () => import('./pages/notifications').then((m) => m.NotificationsPage),
        title: title('Notifications'),
      },
      {
        path: 'community',
        canActivate: [authGuard],
        loadComponent: () => import('./pages/community').then((m) => m.CommunityPage),
        title: title('Community'),
        data: { tab: 'chats' },
      },
      {
        path: 'community/people',
        canActivate: [authGuard],
        loadComponent: () => import('./pages/community').then((m) => m.CommunityPage),
        title: title('Community'),
        data: { tab: 'people' },
      },
      {
        path: 'community/chat/:username',
        canActivate: [authGuard],
        loadComponent: () => import('./pages/chat').then((m) => m.ChatPage),
        title: title('Community'),
      },
      {
        path: 'nutrition',
        canActivate: [authGuard],
        loadComponent: () => import('./pages/guide').then((m) => m.GuidePage),
        title: title('Nutrition'),
        data: { guide: 'nutrition' },
      },
      {
        path: 'business',
        canActivate: [authGuard],
        loadComponent: () => import('./pages/business').then((m) => m.BusinessPage),
        title: title('Business'),
      },
      {
        path: 'relationships',
        canActivate: [authGuard],
        loadComponent: () => import('./pages/guide').then((m) => m.GuidePage),
        title: title('Relationships'),
        data: { guide: 'relationships' },
      },
      {
        path: 'level-up',
        canActivate: [authGuard],
        loadComponent: () => import('./pages/level').then((m) => m.LevelPage),
        title: title('Body level-up'),
      },
      {
        path: 'settings',
        canActivate: [authGuard],
        loadComponent: () => import('./pages/settings').then((m) => m.SettingsPage),
        title: title('Settings'),
        children: [
          { path: '', pathMatch: 'full', redirectTo: 'account' },
          { path: 'account', loadComponent: () => import('./pages/settings').then((m) => m.AccountSettings) },
          { path: 'password', loadComponent: () => import('./pages/settings').then((m) => m.PasswordSettings) },
          { path: 'devices', loadComponent: () => import('./pages/settings').then((m) => m.DevicesSettings) },
          { path: 'telegram', loadComponent: () => import('./pages/settings').then((m) => m.TelegramSettings) },
          { path: 'display', loadComponent: () => import('./pages/settings').then((m) => m.DisplaySettings) },
        ],
      },
      {
        path: 'about',
        loadComponent: () => import('./pages/about').then((m) => m.AboutPage),
      },
      // Profiles and posts live at the root, like /alice and /alice/status/<id>.
      {
        path: ':username',
        loadComponent: () => import('./pages/profile').then((m) => m.ProfilePage),
        data: { tab: 'posts' },
      },
      {
        path: ':username/with_replies',
        loadComponent: () => import('./pages/profile').then((m) => m.ProfilePage),
        data: { tab: 'replies' },
      },
      {
        path: ':username/likes',
        canActivate: [authGuard],
        loadComponent: () => import('./pages/profile').then((m) => m.ProfilePage),
        data: { tab: 'likes' },
      },
      {
        path: ':username/followers',
        canActivate: [authGuard],
        loadComponent: () => import('./pages/follows').then((m) => m.FollowsPage),
        data: { direction: 'followers' },
      },
      {
        path: ':username/following',
        canActivate: [authGuard],
        loadComponent: () => import('./pages/follows').then((m) => m.FollowsPage),
        data: { direction: 'following' },
      },
      {
        path: ':username/status/:id',
        loadComponent: () => import('./pages/post-detail').then((m) => m.PostDetailPage),
        title: title('Post'),
      },
    ],
  },
  { path: '**', redirectTo: 'home' },
];
