"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { AssistantForm } from "@/components/assistant-form";

export function AskMias() {
  const dialog = useRef<HTMLDialogElement>(null);
  const launcher = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const jobReference = /^\/account\/jobs\/(JOB-[A-Z0-9-]{1,76})\/?$/i.exec(pathname)?.[1];

  useEffect(() => {
    dialog.current?.close();
  }, [pathname]);

  // The standalone account page already contains the chat.
  if (pathname === "/account/assistant") return null;

  return <>
    <button type="button" ref={launcher} className="button assistant-launcher" aria-haspopup="dialog" aria-controls="ask-mias-dialog"
      onClick={() => { dialog.current?.showModal(); setOpen(true); }}>
      <span className="assistant-launcher-icon" aria-hidden="true">•••</span> Ask Mias
    </button>
    <dialog id="ask-mias-dialog" ref={dialog} className="assistant-dialog" aria-labelledby="ask-mias-title"
      onClick={event => { if (event.target === event.currentTarget) dialog.current?.close(); }}
      onClose={() => { setOpen(false); launcher.current?.focus(); }}>
      <header className="assistant-dialog-header">
        <h2 id="ask-mias-title">Ask Mias</h2>
        <button type="button" onClick={() => dialog.current?.close()} aria-label="Close Ask Mias">×</button>
      </header>
      {open && <AssistantForm jobReference={jobReference} />}
    </dialog>
  </>;
}
