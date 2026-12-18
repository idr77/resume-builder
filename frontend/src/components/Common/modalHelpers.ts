/**
 * Détermine si une touche clavier doit fermer la modale active.
 */
export function shouldCloseModalOnKeyDown(
  key: string,
  options: { closeDisabled?: boolean; defaultPrevented?: boolean } = {}
): boolean {
  if (options.closeDisabled || options.defaultPrevented) {
    return false;
  }
  return key === 'Escape';
}
