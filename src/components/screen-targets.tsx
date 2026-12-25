import { ScreenGroupButtons } from "@/components/screen-group-buttons";
import type { Screen } from "@/lib/demo-data";
import { screenStatusLabel } from "@/lib/screen-status";

type ScreenTargetsProps = {
  screens: Screen[];
  selectedIds: string[];
  disabled?: boolean;
  onToggle: (screenId: string) => void;
  onChange: (screenIds: string[]) => void;
};

export function ScreenTargets({ screens, selectedIds, disabled, onToggle, onChange }: ScreenTargetsProps) {
  return <div className="resolved-targets">
    <strong>{selectedIds.length === 1 ? "1 screen selected" : `${selectedIds.length} screens selected`}</strong>
    <ScreenGroupButtons screens={screens} selectedIds={selectedIds} disabled={disabled} onChange={onChange} />
    {screens.map((screen) => <label className="target-option" key={screen.id}>
      <input type="checkbox" disabled={disabled} checked={selectedIds.includes(screen.id)} onChange={() => onToggle(screen.id)} />
      <p>
        <b>{screen.name}</b>
        <small>{screen.campus} · {screen.tags.join(", ")}</small>
        {screen.phoneSlug
          ? <small>Public page. Leave out names and personal details.</small>
          : <small className="target-status"><span className={`status-dot status-dot--${screen.status}`} aria-hidden="true" />{screenStatusLabel(screen.status)}</small>}
      </p>
    </label>)}
  </div>;
}
