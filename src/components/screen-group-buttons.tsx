import type { Screen } from "@/lib/demo-data";
import { screenGroups, toggleScreenGroup } from "@/lib/screen-groups";

type ScreenGroupButtonsProps = {
  screens: Screen[];
  selectedIds: string[];
  disabled?: boolean;
  onChange: (screenIds: string[]) => void;
};

export function ScreenGroupButtons({ screens, selectedIds, disabled, onChange }: ScreenGroupButtonsProps) {
  const groups = screenGroups(screens);
  if (!groups.length) return null;
  return <div className="screen-groups" role="group" aria-label="Choose screens by campus or tag">
    {groups.map((group) => <button key={group.screenIds.join() + group.label} type="button" disabled={disabled} aria-pressed={group.screenIds.every((id) => selectedIds.includes(id))} onClick={() => onChange(toggleScreenGroup(selectedIds, group))}>{group.label} <span>{group.screenIds.length}</span></button>)}
  </div>;
}
