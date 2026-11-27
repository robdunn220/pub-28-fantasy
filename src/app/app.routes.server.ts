import { RenderMode, ServerRoute } from '@angular/ssr';

export const serverRoutes: ServerRoute[] = [
  {
    path: '**',
    // Auth lives in the browser (Supabase session), so pages render client-side.
    renderMode: RenderMode.Client,
  }
];
