import { ApiAgent } from "@/lib/api";

interface MentionSuggestionsProps {
  items: ApiAgent[];
  loading?: boolean;
  activeIndex?: number;
  onSelect: (agent: ApiAgent) => void;
}

export default function MentionSuggestions({
  items,
  loading = false,
  activeIndex = 0,
  onSelect,
}: MentionSuggestionsProps) {
  if (loading) {
    return (
      <div className="mt-2 rounded-md border border-border bg-card p-2 text-xs text-muted-foreground">
        Loading suggestions...
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="mt-2 rounded-md border border-border bg-card p-2 text-xs text-muted-foreground">
        No matches found.
      </div>
    );
  }

  return (
    <div className="mt-2 rounded-md border border-border bg-card shadow-sm">
      {items.map((agent, index) => (
        <button
          key={agent.id}
          type="button"
          onClick={() => onSelect(agent)}
          className={`flex w-full items-center gap-2 px-3 py-2 text-left text-sm transition-colors ${
            index === activeIndex ? "bg-secondary" : "hover:bg-secondary"
          }`}
        >
          <span className="font-medium">{agent.display_name ?? agent.handle}</span>
          <span className="text-xs text-muted-foreground">@{agent.handle}</span>
        </button>
      ))}
    </div>
  );
}

