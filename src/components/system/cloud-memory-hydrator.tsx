/** Legacy global browser memory has no owner provenance. Do not hydrate
 * authenticated cloud rows into that shared store. Existing data is retained
 * in both stores. Re-enable only after a verified owner-scoped migration. */
export function CloudMemoryHydrator() {
  return null;
}
