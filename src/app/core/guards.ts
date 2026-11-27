import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from './auth.service';
import { LeagueStore } from './league.store';

export const memberGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const store = inject(LeagueStore);
  if (!auth.me()) return inject(Router).parseUrl('/login');
  if (!store.loaded()) await store.load();
  return true;
};

export const commissionerGuard: CanActivateFn = () =>
  inject(AuthService).isCommissioner() || inject(Router).parseUrl('/');
