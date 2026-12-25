import { RemoveDialog } from "@/components/remove-dialog";
import { urgencyLabel } from "@/lib/campaign-display";
import type { NoticeTemplate } from "@/lib/notice-templates";

type TemplatePickerProps = {
  templates: NoticeTemplate[];
  tenantId: string;
  canDelete: boolean;
  onUse: (template: NoticeTemplate) => void;
};

export function TemplatePicker({ templates, tenantId, canDelete, onUse }: TemplatePickerProps) {
  return <section className="template-picker" aria-labelledby="template-picker-title">
    <h3 id="template-picker-title">Start from a template</h3>
    <ul>{templates.map((template) => <li key={template.id}>
      <button type="button" onClick={() => onUse(template)}>
        <strong>{template.name}</strong>
        <small>{template.copyBlocks.map((block) => block.languageName).join(", ")}{template.urgency === "normal" ? "" : ` · ${urgencyLabel(template.urgency)}`}</small>
      </button>
      {canDelete ? <RemoveDialog
        label="Delete"
        ariaLabel={`Delete template ${template.name}`}
        className="button button--quiet"
        title={`Delete “${template.name}”?`}
        description="This deletes the template for everyone in this workspace. Announcements made from it stay as they are."
        url="/api/templates"
        body={{ tenantId, templateId: template.id }}
      /> : null}
    </li>)}</ul>
  </section>;
}
