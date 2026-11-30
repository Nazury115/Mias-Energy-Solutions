"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { AskMiasIcon } from "@/components/ask-mias-icon";
import { AssistantForm } from "@/components/assistant-form";

// The floating button never covers sign-in and password forms (ASK-M7, ACC-1); the account chat page already contains the chat.
const hiddenOn = ["/account/assistant", "/sign-in", "/sign-up", "/forgot-password", "/reset-password", "/verify-email", "/invite", "/job-invite"];

export function AskMias() {
  const dialog = useRef<HTMLDialogElement>(null);
  const launcher = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const jobReference = /^\/(?:account|staff)\/jobs\/(JOB-[A-Z0-9-]{1,76})\/?$/i.exec(pathname)?.[1];
  const staffMode = pathname === "/staff" || pathname.startsWith("/staff/");

  useEffect(() => {
    dialog.current?.close();
  }, [pathname]);

  // Other buttons (for example on My account) open this same chat instead of adding a second one.
  useEffect(() => {
    const openChat = () => { dialog.current?.showModal(); setOpen(true); };
    window.addEventListener("mias:open-assistant", openChat);
    return () => window.removeEventListener("mias:open-assistant", openChat);
  }, []);

  if (hiddenOn.includes(pathname)) return null;

  return <>
    <button type="button" ref={launcher} className="button assistant-launcher" aria-haspopup="dialog" aria-controls="ask-mias-dialog"
      onClick={() => { dialog.current?.showModal(); setOpen(true); }}>
      <AskMiasIcon className="assistant-launcher-icon" /> Ask Mias
    </button>
    <dialog id="ask-mias-dialog" ref={dialog} className="assistant-dialog" aria-labelledby="ask-mias-title"
      onClick={event => { if (event.target === event.currentTarget) dialog.current?.close(); }}
      onClose={() => { setOpen(false); launcher.current?.focus(); }}>
      <header className="assistant-dialog-header">
        <span className="assistant-avatar"><AskMiasIcon /></span>
        <div><h2 id="ask-mias-title">Ask Mias</h2><p>{staffMode ? "Staff mode · drafts are never saved for you" : "AI assistant · not a person"}</p></div>
        <button type="button" onClick={() => dialog.current?.close()} aria-label="Close Ask Mias">×</button>
      </header>
      {open && <AssistantForm jobReference={jobReference} staffMode={staffMode} />}
    </dialog>
  </>;
}
