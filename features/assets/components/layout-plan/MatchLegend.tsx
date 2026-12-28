import { SHAPE_MATCHES } from "../../schemas/estate-layout.schema";
import { IGNORED_COLOR, MATCH_COLORS, MATCH_LABELS } from "../../lib/layout-plan";

/** The review board's colour key, under every plan view. */
export function MatchLegend() {
  return (
    <div className="flex flex-wrap gap-x-3.5 gap-y-1 border-t px-4 py-2.5 text-xs text-muted-foreground">
      {SHAPE_MATCHES.map((m) => (
        <span key={m} className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-[3px]" style={{ background: MATCH_COLORS[m] }} aria-hidden />
          {MATCH_LABELS[m]}
        </span>
      ))}
      <span className="flex items-center gap-1.5">
        <span className="h-3 w-3 rounded-[3px] opacity-60" style={{ background: IGNORED_COLOR }} aria-hidden />
        Not a plot
      </span>
    </div>
  );
}
