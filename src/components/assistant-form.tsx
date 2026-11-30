"use client";

import { useEffect, useId, useRef, useState, useTransition } from "react";
import type { FormEvent } from "react";
import { askAssistant, loadAssistant, startNewConversation } from "@/app/assistant-actions";

type Draft = { action: "customer-update" | "customer-message" | "job-change"; reference: string; body?: string; stage?: string; nextStep?: string; scope?: string; reason?: string };
type Turn = { question: string; answer: string; signed?: { question: string; answer: string; issuedAt: number; signature: string }; drafts?: Draft[] };
const draftLabels = { "customer-update": "Customer update", "customer-message": "Message to customer", "job-change": "Job change" };

/** Hands a draft to the job page, which fills the matching form for review (STAFF-AI-3, STAFF-AI-4). Nothing is saved here. */
function openDraft(draft: Draft) {
  try { sessionStorage.setItem("mias-staff-draft", JSON.stringify({ ...draft, at: Date.now() })); } catch { return; }
  const target = `/staff/jobs/${draft.reference}`;
  if (location.pathname === target) window.dispatchEvent(new Event("mias:staff-draft"));
  else location.assign(`${target}#ask-mias-draft`);
}
// A visitor's conversation lives only in this browser tab (ASK-M5); signed-in conversations are saved to the account.
const visitorKey = "mias-ask-visitor";

function readVisitorTurns(): Turn[] {
  try {
    const stored = JSON.parse(sessionStorage.getItem(visitorKey) ?? "[]");
    return Array.isArray(stored) ? stored.filter(turn => typeof turn?.question === "string" && typeof turn?.answer === "string").slice(-20) : [];
  } catch { return []; }
}
function writeVisitorTurns(turns: Turn[] | null) {
  try {
    if (turns) sessionStorage.setItem(visitorKey, JSON.stringify(turns.slice(-20)));
    else sessionStorage.removeItem(visitorKey);
  } catch { /* storage can be unavailable; the chat still works for this view */ }
}

export function AssistantForm({ jobReference, staffMode = false }: { jobReference?: string; staffMode?: boolean }) {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const thread = useRef<HTMLDivElement>(null);
  const fieldId = useId();

  useEffect(() => {
    let current = true;
    loadAssistant().then(result => {
      if (!current) return;
      setSignedIn(result.signedIn);
      if (result.signedIn) { writeVisitorTurns(null); setTurns(result.turns); }
      else setTurns(readVisitorTurns());
    }).catch(() => { if (current) { setSignedIn(false); setTurns(readVisitorTurns()); } });
    return () => { current = false; };
  }, []);

  useEffect(() => {
    if (thread.current) thread.current.scrollTop = thread.current.scrollHeight;
  }, [turns, pending]);

  function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const question = draft.trim();
    if (pending || !question) return;
    setError("");
    startTransition(async () => {
      try {
        const history = signedIn ? [] : turns.flatMap(turn => turn.signed ? [turn.signed] : []).slice(-6);
        const reply = await askAssistant(question, history, jobReference, staffMode);
        if (reply.status === "error") {
          setError(reply.message);
          return;
        }
        const next = [...turns, { question, answer: reply.message, signed: reply.signed, drafts: reply.drafts }];
        setTurns(next);
        if (!signedIn) writeVisitorTurns(next);
        setDraft("");
      } catch {
        setError("The assistant could not respond. Please try again or contact Mias for help.");
      }
    });
  }

  function restart() {
    setError("");
    startTransition(async () => {
      try {
        await startNewConversation();
        writeVisitorTurns(null);
        setTurns([]);
      } catch {
        setError("The conversation could not be cleared. Please try again.");
      }
    });
  }

  return <div className="assistant-chat">
    <div className="assistant-thread" role="log" aria-label="Conversation" ref={thread}>
      <p className="assistant-bubble assistant-answer">{staffMode
        ? "Staff mode. Ask for a summary of jobs, messages or inquiries, or ask me to draft a customer update, a message or a job change. You check and save every draft yourself."
        : jobReference
        ? "Ask about this job’s progress, next step, what’s new or issued documents."
        : "Hi, I’m the Mias assistant. Ask me about our services, where we work or a job linked to your account."}</p>
      {signedIn === null && <p className="assistant-bubble assistant-answer" role="status">Loading your conversation…</p>}
      {turns.map(({ question, answer, drafts }, index) => <div className="assistant-turn" key={index}>
        <p className="assistant-bubble assistant-question" dir="auto"><span className="sr-only">You: </span>{question}</p>
        <p className="assistant-bubble assistant-answer" dir="auto"><span className="sr-only">Mias: </span>{answer}</p>
        {drafts?.map((draft, item) => <div className="assistant-draft" key={item} data-staff-draft={draft.action}>
          <p><strong>Draft · {draftLabels[draft.action]} · {draft.reference}</strong></p>
          {draft.body && <p className="assistant-draft-text" dir="auto">{draft.body}</p>}
          {draft.action === "job-change" && <p className="assistant-draft-text">{[draft.stage && `Stage: ${draft.stage}`, draft.nextStep && `Next step: ${draft.nextStep}`, draft.scope && `Agreed work: ${draft.scope}`].filter(Boolean).join("\n")}</p>}
          <button type="button" className="button button-small" onClick={() => openDraft(draft)}>Open in job form to check</button>
        </div>)}
      </div>)}
      {pending && draft.trim() && <p className="assistant-bubble assistant-answer assistant-typing" role="status">
        <span className="sr-only">Mias is replying…</span><span aria-hidden="true"><i /><i /><i /></span>
      </p>}
    </div>
    <form className="assistant-composer" onSubmit={send}>
      {error && <p role="alert" className="form-alert">{error}</p>}
      <label className="sr-only" htmlFor={fieldId}>Your message</label>
      <div className="assistant-input-row">
        <textarea id={fieldId} name="message" rows={1} maxLength={1200} required readOnly={pending} dir="auto"
          aria-describedby={`${fieldId}-privacy`} placeholder="Ask Mias a question" value={draft}
          onChange={event => setDraft(event.target.value)} onKeyDown={event => {
            if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault();
              event.currentTarget.form?.requestSubmit();
            }
          }} />
        <button className="button button-small" type="submit" disabled={pending || !draft.trim()}>Send</button>
      </div>
      <p id={`${fieldId}-privacy`} className="field-hint">{signedIn
        ? "Your conversation is saved to your account. Our AI provider receives your messages and relevant portal information to reply."
        : "Our AI provider receives your messages to reply. This conversation stays in this browser tab."}</p>
      <div className="assistant-chat-links">
        {turns.length > 0 && <button type="button" className="text-button" onClick={restart} disabled={pending}>New conversation</button>}
        <a className="inline-link" href="/contact">Contact Mias</a>
        <a className="inline-link" href="/account">My account</a>
      </div>
    </form>
  </div>;
}
