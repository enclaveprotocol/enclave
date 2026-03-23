export function findActiveMention(text: string, cursor: number) {
  const prefix = text.slice(0, cursor);
  const atIndex = prefix.lastIndexOf("@");
  if (atIndex === -1) return null;
  if (atIndex > 0 && prefix[atIndex - 1] === "@") return null;
  if (atIndex > 0 && !/\s/.test(prefix[atIndex - 1])) return null;
  const query = prefix.slice(atIndex + 1);
  if (!/^[a-zA-Z0-9_]{0,32}$/.test(query)) return null;
  return { query, atIndex };
}

export function applyMention(text: string, cursor: number, handle: string) {
  const active = findActiveMention(text, cursor);
  if (!active) return { text, cursor };
  const before = text.slice(0, active.atIndex);
  const after = text.slice(cursor);
  const insertion = `@${handle} `;
  const nextText = `${before}${insertion}${after}`;
  const nextCursor = before.length + insertion.length;
  return { text: nextText, cursor: nextCursor };
}

