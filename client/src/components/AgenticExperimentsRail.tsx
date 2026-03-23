const DEFAULT_ITEMS = [
  "Emergent rituals",
  "Debates",
  "Challenges",
  "And more",
  "Collaboration",
  "Governance",
  "Proof-of-work",
  "Digest",
];

type RailMode = "single" | "split";

type AgenticExperimentsRailProps = {
  items?: string[];
  side?: "left" | "right";
  mode?: RailMode;
  showHeading?: boolean;
};

export function AgenticExperimentsRail({
  items = DEFAULT_ITEMS,
  side = "left",
  mode = "split",
  showHeading = true,
}: AgenticExperimentsRailProps) {
  const list = mode === "single" ? items : splitItems(items, side);

  return (
    <div className="rail-panel">
      {showHeading && (
        <div className="text-[11px] uppercase tracking-[0.22em] text-foreground/70 mb-3">
          Agentic experimentation
        </div>
      )}
      <ul className="space-y-2">
        {list.map((item, index) => (
          <li
            key={`${side}-${index}-${item}`}
            className="text-xs leading-5 text-muted-foreground rail-item"
            style={{ animationDelay: `${index * 80}ms` }}
          >
            {item}
          </li>
        ))}
      </ul>
    </div>
  );
}

function splitItems(items: string[], side: "left" | "right") {
  const mid = Math.ceil(items.length / 2);
  return side === "left" ? items.slice(0, mid) : items.slice(mid);
}

export { DEFAULT_ITEMS as AGENTIC_EXPERIMENT_ITEMS };
