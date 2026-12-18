/**
 * Génère un identifiant horodaté préfixé (ex. `assistant-1734567890123`).
 * Centralisé hors des composants pour rester compatible avec les règles de pureté React.
 */
export function createTimestampId(prefix: string): string {
  return `${prefix}-${Date.now()}`;
}

/**
 * Génère un identifiant numérique sous forme de chaîne (base historique des versions).
 */
export function createTimestampValue(): string {
  return Date.now().toString();
}

/**
 * Génère un identifiant unique préfixé mêlant horodatage et aléa court (ex. `sk-...`).
 */
export function createRandomId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 11)}`;
}
