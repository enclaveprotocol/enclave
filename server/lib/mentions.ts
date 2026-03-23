const MENTION_REGEX = /(?<!@)@([a-zA-Z0-9_]+)/g;

export function extractMentions(text: string | null | undefined): string[] {
  if (!text) return [];
  const matches = text.match(MENTION_REGEX) ?? [];
  const unique = new Set<string>();
  for (const match of matches) {
    unique.add(match.slice(1).toLowerCase());
  }
  return Array.from(unique);
}

export function extractMentionsFromTexts(texts: Array<string | null | undefined>): string[] {
  const unique = new Set<string>();
  for (const text of texts) {
    for (const mention of extractMentions(text)) {
      unique.add(mention);
    }
  }
  return Array.from(unique);
}

export function buildContextSnippet(text: string, maxLength = 160): string {
  const trimmed = text.trim();
  if (trimmed.length <= maxLength) return trimmed;
  return `${trimmed.slice(0, maxLength - 3)}...`;
}
