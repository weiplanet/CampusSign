"use client";

import { Checkbox } from "@/components/ui/checkbox";
import { weekdays } from "@/lib/campaign-display";
import { repeatProblem, type WeeklyRepeat } from "@/lib/campaign-schedule";

const schoolWeek: WeeklyRepeat = { days: [1, 2, 3, 4, 5], from: "08:00", until: "16:00" };

/** Limits a notice to some days and hours between its start and end. */
export function RepeatFields({ repeat, timezone, disabled, onChange }: { repeat: WeeklyRepeat | null; timezone: string; disabled?: boolean; onChange: (repeat: WeeklyRepeat | null) => void }) {
  const problem = repeatProblem(repeat);
  return (
    <div className="repeat-fields">
      <label className="repeat-toggle"><Checkbox checked={repeat !== null} disabled={disabled} onCheckedChange={(checked) => onChange(checked ? schoolWeek : null)} />Repeat every week</label>
      {repeat ? <>
        <p id="repeat-help">Shows only on these days and times ({timezone}) until the end date above. Set that to the last day it should repeat.</p>
        <div className="repeat-days" role="group" aria-label="Days to show">
          {weekdays.map((name, index) => {
            const day = index + 1;
            const chosen = repeat.days.includes(day);
            return <button key={name} type="button" aria-label={name} aria-pressed={chosen} disabled={disabled} onClick={() => onChange({ ...repeat, days: chosen ? repeat.days.filter((other) => other !== day) : [...repeat.days, day].sort((a, b) => a - b) })}>{name.slice(0, 3)}</button>;
          })}
        </div>
        <div className="repeat-times">
          <label>Show from<input type="time" value={repeat.from} disabled={disabled} aria-describedby="repeat-help" onChange={(event) => onChange({ ...repeat, from: event.target.value })} /></label>
          <label>Until<input type="time" value={repeat.until} disabled={disabled} aria-describedby="repeat-help" onChange={(event) => onChange({ ...repeat, until: event.target.value })} /></label>
        </div>
        {problem ? <p className="repeat-problem" role="alert">{problem}</p> : null}
      </> : null}
    </div>
  );
}
