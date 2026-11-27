import { Routes } from '@angular/router';
import { commissionerGuard, memberGuard } from './core/guards';

export const routes: Routes = [
  { path: 'login', loadComponent: () => import('./pages/login/login').then((m) => m.LoginPage) },
  {
    path: '',
    loadComponent: () => import('./layout/shell').then((m) => m.Shell),
    canActivate: [memberGuard],
    children: [
      { path: '', loadComponent: () => import('./pages/home/home').then((m) => m.HomePage) },
      { path: 'matchups', loadComponent: () => import('./pages/placeholder').then((m) => m.PlaceholderPage), data: { title: 'Matchups' } },
      { path: 'standings', loadComponent: () => import('./pages/placeholder').then((m) => m.PlaceholderPage), data: { title: 'Standings' } },
      { path: 'team/:id', loadComponent: () => import('./pages/placeholder').then((m) => m.PlaceholderPage), data: { title: 'Team' } },
      { path: 'players', loadComponent: () => import('./pages/placeholder').then((m) => m.PlaceholderPage), data: { title: 'Players' } },
      { path: 'draft', loadComponent: () => import('./pages/placeholder').then((m) => m.PlaceholderPage), data: { title: 'Draft' } },
      { path: 'trades', loadComponent: () => import('./pages/placeholder').then((m) => m.PlaceholderPage), data: { title: 'Trades' } },
      {
        path: 'commish',
        canActivate: [commissionerGuard],
        loadComponent: () => import('./pages/commish/commish').then((m) => m.CommishPage),
      },
    ],
  },
  { path: '**', redirectTo: '' },
];
