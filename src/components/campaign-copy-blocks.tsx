"use client";

import { createCampaignCopyBlock, languageDirection, supportedLanguages, type CampaignContent, type SupportedLanguageCode } from "@/lib/campaign-content";

type CampaignCopyBlocksProps = {
  copyBlocks: CampaignContent["copyBlocks"];
  disabled?: boolean;
  onChange: (copyBlocks: CampaignContent["copyBlocks"]) => void;
};

const languageCodes = Object.keys(supportedLanguages) as SupportedLanguageCode[];

export function CampaignCopyBlocks({ copyBlocks, disabled = false, onChange }: CampaignCopyBlocksProps) {
  const usedCodes = new Set(copyBlocks.map((block) => block.languageCode));
  const unusedCodes = languageCodes.filter((code) => !usedCodes.has(code));

  function updateBlock(index: number, field: "headline" | "body", value: string) {
    onChange(copyBlocks.map((block, blockIndex) => blockIndex === index ? { ...block, [field]: value } : block));
  }

  function updateLanguage(index: number, code: SupportedLanguageCode) {
    onChange(copyBlocks.map((block, blockIndex) => blockIndex === index ? { ...block, languageCode: code, languageName: supportedLanguages[code] } : block));
  }

  return (
    <div className="variant-stack">
      {copyBlocks.map((block, index) => (
        <fieldset className="variant-card" key={block.languageCode}>
          <legend>{block.languageName}</legend>
          {index === 0 ? null : (
            <div className="variant-language-row">
              <label>Language<select value={block.languageCode} onChange={(event) => updateLanguage(index, event.target.value as SupportedLanguageCode)}>{[block.languageCode, ...unusedCodes].map((code) => <option key={code} value={code}>{supportedLanguages[code]}</option>)}</select></label>
              <button className="text-button" type="button" disabled={disabled} onClick={() => onChange(copyBlocks.filter((_, blockIndex) => blockIndex !== index))}>Remove</button>
            </div>
          )}
          <label>Headline<input lang={block.languageCode} dir={languageDirection(block.languageCode)} maxLength={100} value={block.headline} onChange={(event) => updateBlock(index, "headline", event.target.value)} /></label>
          <label>Screen copy<textarea lang={block.languageCode} dir={languageDirection(block.languageCode)} maxLength={300} rows={3} value={block.body} onChange={(event) => updateBlock(index, "body", event.target.value)} /></label>
          <div className="character-count"><span>{block.headline.length}/100 headline</span><span>{block.body.length}/300 body</span></div>
        </fieldset>
      ))}
      {unusedCodes.length ? <div><button className="button button--secondary" type="button" disabled={disabled} onClick={() => onChange([...copyBlocks, createCampaignCopyBlock(unusedCodes[0])])}>+ Add language</button></div> : null}
    </div>
  );
}
