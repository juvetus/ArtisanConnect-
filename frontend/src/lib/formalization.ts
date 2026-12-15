export function parseFormalizationDocumentUrls(value?: string | null): string[] {
  if (!value) return [];
  try {
    const parsed: unknown = JSON.parse(value);
    if (Array.isArray(parsed)) {
      return parsed.filter((url): url is string => typeof url === 'string' && url.trim().length > 0);
    }
  } catch {
    // Legacy records can contain a single URL instead of a JSON array.
  }
  return value.trim() ? [value.trim()] : [];
}
