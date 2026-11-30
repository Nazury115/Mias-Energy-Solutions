"use client";

import { AskMiasIcon } from "@/components/ask-mias-icon";

/** Opens the site-wide Ask Mias chat. */
export function OpenAskMias() {
  return <button type="button" className="button button-light ask-mias-action" onClick={() => window.dispatchEvent(new Event("mias:open-assistant"))}>
    <AskMiasIcon className="assistant-launcher-icon on-light" /> Ask Mias
  </button>;
}
