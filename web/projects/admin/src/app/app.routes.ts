import { Routes } from '@angular/router';
import { adminGuard } from '@erkek/shared';

export const routes: Routes = [
  { path: 'login', loadComponent: () => import('./pages/login').then((m) => m.LoginPage), title: 'Admin · Sign in' },
  {
    path: '',
    loadComponent: () => import('./layout').then((m) => m.Layout),
    canActivate: [adminGuard],
    children: [
      {
        path: '',
        pathMatch: 'full',
        loadComponent: () => import('./pages/dashboard').then((m) => m.DashboardPage),
        title: 'Admin · Dashboard',
      },
      {
        path: 'users',
        loadComponent: () => import('./pages/users').then((m) => m.UsersPage),
        title: 'Admin · Users',
      },
      {
        path: 'users/new',
        loadComponent: () => import('./pages/user').then((m) => m.UserPage),
        title: 'Admin · New user',
      },
      {
        path: 'users/:id',
        loadComponent: () => import('./pages/user').then((m) => m.UserPage),
        title: 'Admin · User',
      },
      {
        path: 'posts',
        loadComponent: () => import('./pages/posts').then((m) => m.PostsPage),
        title: 'Admin · Posts',
      },
      {
        path: 'posts/new',
        loadComponent: () => import('./pages/post').then((m) => m.PostPage),
        title: 'Admin · New post',
      },
      {
        path: 'posts/:id',
        loadComponent: () => import('./pages/post').then((m) => m.PostPage),
        title: 'Admin · Post',
      },
    ],
  },
  { path: '**', redirectTo: '' },
];
