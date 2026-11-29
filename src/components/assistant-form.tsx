"use client";

import { useEffect, useId, useRef, useState, useTransition } from "react";
import type { FormEvent } from "react";
import { askAssistant } from "@/app/assistant-actions";

type Turn = { question: string; answer: string };

export function AssistantForm({ jobReference }: { jobReference?: string }) {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const thread = useRef<HTMLDivElement>(null);
  const fieldId = useId();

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
        const reply = await askAssistant(question, turns.slice(-4).map(turn => turn.question), jobReference);
        if (reply.status === "error") {
          setError(reply.message);
          return;
        }
        setTurns(current => [...current, { question, answer: reply.message }]);
        setDraft("");
      } catch {
        setError("The assistant could not respond. Please try again or contact Mias for help.");
      }
    });
  }

  return <div className="assistant-chat">
    <div className="assistant-thread" role="log" aria-label="Conversation" ref={thread}>
      <p className="assistant-bubble assistant-answer">{jobReference
        ? "Ask about this job’s progress, next step or issued documents."
        : "Hi, I’m the Mias assistant. Ask me about our services, where we work or a job linked to your account."}</p>
      {turns.map(({ question, answer }, index) => <div className="assistant-turn" key={index}>
        <p className="assistant-bubble assistant-question" dir="auto"><span className="sr-only">You: </span>{question}</p>
        <p className="assistant-bubble assistant-answer" dir="auto"><span className="sr-only">Mias: </span>{answer}</p>
      </div>)}
      {pending && <p className="assistant-bubble assistant-answer" role="status">Mias is replying…</p>}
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
      <p id={`${fieldId}-privacy`} className="field-hint">Our AI provider receives your messages and relevant portal information to generate replies.</p>
      <div className="assistant-chat-links">
        <a className="inline-link" href="/contact">Contact Mias</a>
        <a className="inline-link" href="/account">My account</a>
      </div>
    </form>
  </div>;
}
