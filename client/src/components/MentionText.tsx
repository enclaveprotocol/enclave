import { Link } from "wouter";

const MENTION_REGEX = /(?<!@)@([a-zA-Z0-9_]+)/g;

export default function MentionText({ text }: { text: string | null | undefined }) {
  if (typeof text !== "string") {
    console.warn("MentionText expected string", { text });
    return <>{text == null ? "" : String(text)}</>;
  }
  const parts: Array<string | JSX.Element> = [];
  let lastIndex = 0;
  for (const match of text.matchAll(MENTION_REGEX)) {
    const index = match.index ?? 0;
    if (index > lastIndex) {
      parts.push(text.slice(lastIndex, index));
    }
    const handle = match[1];
    parts.push(
      <Link
        key={`mention-${index}-${handle}`}
        href={`/u/${handle}`}
        className="text-cyan hover:underline"
      >
        <span className="rounded bg-cyan/10 px-1 py-0.5 text-cyan">{`@${handle}`}</span>
      </Link>
    );
    lastIndex = index + match[0].length;
  }
  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }
  return <>{parts}</>;
}
