"use client";

import { useEffect, useState } from "react";

type Draft = { action: "customer-update" | "customer-message" | "job-change"; reference: string; body?: string; stage?: string; nextStep?: string; scope?: string; reason?: string; at?: number };

// Fields per draft type on the staff job page. Values are typed into the existing forms; saving stays with staff (STAFF-AI-3, STAFF-AI-4).
const targets: Record<Draft["action"], [string, keyof Draft][]> = {
  "customer-update": [["#job-update", "body"]],
  "customer-message": [["#job-message", "body"]],
  "job-change": [["#job-scope", "scope"], ["#job-next", "nextStep"], ["#job-stage", "stage"], ["#job-reason", "reason"]],
};

function setValue(element: HTMLTextAreaElement | HTMLSelectElement, value: string) {
  // Use the native setter so React and the form's draft tracking both see the change.
  const prototype = element instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLTextAreaElement.prototype;
  Object.getOwnPropertyDescriptor(prototype, "value")?.set?.call(element, value);
  element.dispatchEvent(new Event("input", { bubbles: true }));
  element.dispatchEvent(new Event("change", { bubbles: true }));
}

export function StaffDraftAdopter({ reference }: { reference: string }) {
  const [adopted, setAdopted] = useState<Draft["action"] | null>(null);
  useEffect(() => {
    function adopt() {
      let draft: Draft | null = null;
      try { draft = JSON.parse(sessionStorage.getItem("mias-staff-draft") ?? "null"); } catch { return; }
      if (!draft || draft.reference !== reference || !targets[draft.action] || Date.now() - (draft.at ?? 0) > 30 * 60_000) return;
      try { sessionStorage.removeItem("mias-staff-draft"); } catch { /* ignore */ }
      let first: HTMLElement | null = null;
      for (const [selector, field] of targets[draft.action]) {
        const element = document.querySelector<HTMLTextAreaElement | HTMLSelectElement>(selector);
        const value = draft[field];
        if (!element || typeof value !== "string" || !value) continue;
        setValue(element, value);
        first ??= element;
        const form = element.form;
        if (form && !form.querySelector('input[name="assisted"]')) {
          const marker = document.createElement("input");
          marker.type = "hidden"; marker.name = "assisted"; marker.value = "yes";
          form.append(marker);
        }
      }
      if (!first) return;
      setAdopted(draft.action);
      first.scrollIntoView({ block: "center" });
      first.focus({ preventScroll: true });
    }
    adopt();
    window.addEventListener("mias:staff-draft", adopt);
    return () => window.removeEventListener("mias:staff-draft", adopt);
  }, [reference]);
  if (!adopted) return null;
  return <p className="notice assistant-draft-notice" role="status" data-draft-adopted={adopted}>
    Drafted by Ask Mias — check before saving. Nothing has been saved or sent yet.
  </p>;
}
