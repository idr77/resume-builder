import { test, expect } from '@playwright/test';

// Mode local / hors-ligne forcé : aucune requête vers le back-end Spring Boot n'aboutit.
test.beforeEach(async ({ page }) => {
  await page.route('**/api/**', (route) => route.abort());
});

test('smoke: éditeur, navigation 4 modes, onglet ATS et Studio PDF', async ({ page }) => {
  await page.goto('/');

  // L'éditeur s'affiche en mode hors-ligne (sans écran de connexion Cloud).
  // La langue par défaut de l'application est l'anglais.
  await expect(page.getByRole('heading', { name: 'CV Editor' })).toBeVisible();

  // La navigation principale expose les 4 modes de travail.
  const nav = page.getByRole('navigation', { name: 'Main navigation' });
  await expect(nav.getByRole('button', { name: 'CV Editor' })).toBeVisible();
  await expect(nav.getByRole('button', { name: /ATS Matching/ })).toBeVisible();
  await expect(nav.getByRole('button', { name: 'Preview & Export' })).toBeVisible();
  await expect(nav.getByRole('button', { name: 'Tracker' })).toBeVisible();

  // Onglet ATS.
  await nav.getByRole('button', { name: /ATS Matching/ }).click();
  await expect(page.getByRole('heading', { name: 'ATS Optimization Studio' })).toBeVisible();

  // Studio PDF (onglet Aperçu & Export).
  await nav.getByRole('button', { name: 'Preview & Export' }).click();
  await expect(page.getByRole('tablist', { name: 'Document preview' })).toBeVisible();
  await expect(page.getByRole('tab', { name: 'My CV' })).toBeVisible();
  await expect(
    page.getByRole('link', { name: /Download PDF|Generating|Downloaded/ })
  ).toBeVisible();
});

test('smoke: ajout d’une expérience et état vide du tracker', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'CV Editor' })).toBeVisible();

  // Nouveau CV vide par défaut (plus d'expérience de démo pré-remplie) : l'ajout crée la première expérience.
  await page.getByRole('button', { name: /^Experience/ }).click();
  await expect(page.getByRole('button', { name: 'Delete experience' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Add Experience' }).click();
  await expect(page.getByRole('button', { name: 'Delete experience' })).toHaveCount(1);

  // Le tracker affiche son état vide guidant vers la création d'une candidature.
  const nav = page.getByRole('navigation', { name: 'Main navigation' });
  await nav.getByRole('button', { name: 'Tracker' }).click();
  await expect(page.getByRole('heading', { name: 'No applications yet' })).toBeVisible();
  const emptyState = page.locator('[data-component="empty-state"]');
  await expect(emptyState.getByRole('button', { name: 'New Application' })).toBeVisible();
});
