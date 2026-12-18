import { test, expect } from '@playwright/test';

// Mode local / hors-ligne forcé : aucune requête vers le back-end Spring Boot n'aboutit.
test.beforeEach(async ({ page }) => {
  await page.route('**/api/**', (route) => route.abort());
});

test('smoke: éditeur, navigation 4 modes, onglet ATS et Studio PDF', async ({ page }) => {
  await page.goto('/');

  // L'éditeur s'affiche en mode hors-ligne (sans écran de connexion Cloud).
  await expect(page.getByRole('heading', { name: 'Rédaction du CV' })).toBeVisible();

  // La navigation principale expose les 4 modes de travail.
  const nav = page.getByRole('navigation', { name: 'Navigation principale' });
  await expect(nav.getByRole('button', { name: 'Éditeur CV' })).toBeVisible();
  await expect(nav.getByRole('button', { name: /Matching ATS/ })).toBeVisible();
  await expect(nav.getByRole('button', { name: 'Aperçu & Export' })).toBeVisible();
  await expect(nav.getByRole('button', { name: 'Candidatures' })).toBeVisible();

  // Onglet ATS.
  await nav.getByRole('button', { name: /Matching ATS/ }).click();
  await expect(page.getByRole('heading', { name: /Atelier d.Optimisation ATS/ })).toBeVisible();

  // Studio PDF (onglet Aperçu & Export).
  await nav.getByRole('button', { name: 'Aperçu & Export' }).click();
  await expect(page.getByRole('tablist', { name: 'Document à prévisualiser' })).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Mon CV' })).toBeVisible();
  await expect(
    page.getByRole('link', { name: /Télécharger le PDF|Génération en cours|Téléchargé/ })
  ).toBeVisible();
});

test('smoke: ajout d’une expérience et état vide du tracker', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Rédaction du CV' })).toBeVisible();

  // Ajout d'une expérience depuis l'éditeur.
  await page.getByRole('button', { name: /^Expérience/ }).click();
  await page.getByRole('button', { name: 'Ajouter une expérience' }).click();
  await expect(page.getByRole('button', { name: 'Supprimer cette expérience' })).toBeVisible();

  // Le tracker affiche son état vide guidant vers la création d'une candidature.
  const nav = page.getByRole('navigation', { name: 'Navigation principale' });
  await nav.getByRole('button', { name: 'Candidatures' }).click();
  await expect(page.getByRole('heading', { name: 'Aucune candidature enregistrée' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Nouvelle Candidature' })).toBeVisible();
});
