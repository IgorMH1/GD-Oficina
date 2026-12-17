/**
 * Builds an accent-free, lowercased search string for fast indexed SQLite lookups.
 * @param {...(string | number | null | undefined)} fields
 * @returns {string}
 */
export function buildSearchText(...fields) {
  return fields
    .filter((value) => value !== null && value !== undefined && String(value).trim() !== '')
    .map((value) => String(value))
    .join(' ')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}