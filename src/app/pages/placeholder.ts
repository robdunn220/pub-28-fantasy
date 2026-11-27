import { Component, input } from '@angular/core';

/** Stand-in for pages that are planned but not built yet. */
@Component({
  selector: 'app-placeholder',
  template: `
    <h1 class="mb-4 text-2xl font-extrabold">{{ title() }}</h1>
    <div class="card p-8 text-center text-muted">Coming soon.</div>
  `,
})
export class PlaceholderPage {
  readonly title = input('');
}
