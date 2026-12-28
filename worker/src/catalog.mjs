export function normalizeCatalog(catalog) {
  const slug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
  const seen = new Set();
  return catalog.map(({ id, song, options }) => {
    const parts = typeof id === 'string' ? id.split('/') : [];
    const ids = options.map(({ id: option }) => option);
    if (parts.length !== 3 || parts[0] !== song || !parts.every((part) => slug.test(part)) ||
        seen.has(id) || !ids.every((option) => typeof option === 'string' && slug.test(option)) ||
        new Set(ids).size !== ids.length || ids.at(-1) !== 'cant-tell') {
      throw new Error(`Invalid question or option IDs: ${id}`);
    }
    seen.add(id);
    return { id, song, options: ids };
  });
}
