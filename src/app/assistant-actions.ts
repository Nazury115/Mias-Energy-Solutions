"use server";

import { headers } from "next/headers";
import { AIManager, assistantConfigured, assistantUnavailable, type AssistantReply } from "@/server/ai-manager";
import { boundHistory, clearConversation, loadConversation, saveExchange, signVisitorTurn, verifiedVisitorHistory, type SignedTurn, type Turn } from "@/server/assistant-history";
import { claimAssistantMessage } from "@/server/assistant-rate-limit";
import { networkAddress } from "@/server/network-address";
import { getViewer } from "@/server/session";

const messageLimit = 1200;
export type AssistantResult = AssistantReply & { signed?: SignedTurn };

/**
 * Public action. The session, never the chat input, decides access to private lookups (ASK-M2, ASK-M6).
 * Signed-in history comes from the account; visitor history is accepted only with this server's signatures.
 */
export async function askAssistant(message: string, visitorHistory: unknown, jobReference?: string, staffMode = false): Promise<AssistantResult> {
  const question = typeof message === "string" ? message.trim() : "";
  if (!question || question.length > messageLimit) {
    return { status: "error", message: "Enter a question of 1–1,200 characters." };
  }
  if (!assistantConfigured()) return { status: "error", message: assistantUnavailable };

  const viewer = await getViewer();
  const key = viewer ? `account:${viewer.id}` : `network:${networkAddress(await headers()).slice(0, 80)}`;
  if (!claimAssistantMessage(key, viewer?.role === "customer" ? 20 : 12)) {
    return { status: "error", message: "Please wait a minute before sending another message." };
  }

  const history = viewer ? boundHistory(await loadConversation(viewer.id)) : verifiedVisitorHistory(visitorHistory);
  const reference = typeof jobReference === "string" && jobReference.length <= 80 ? jobReference.toUpperCase() : undefined;
  // Staff mode is only honoured for staff sessions; AIManager checks the role again (STAFF-AI-1).
  const reply = await new AIManager().answer(viewer, history, question, reference, { staffMode: staffMode === true });
  if (reply.status === "error") return reply;
  if (viewer) {
    await saveExchange(viewer.id, question, reply.message);
    return reply;
  }
  return { ...reply, signed: signVisitorTurn(question, reply.message) };
}

/** The conversation to show when the chat opens: the saved one for a signed-in person, otherwise the browser tab's own. */
export async function loadAssistant(): Promise<{ signedIn: boolean; turns: Turn[] }> {
  const viewer = await getViewer();
  return viewer ? { signedIn: true, turns: await loadConversation(viewer.id) } : { signedIn: false, turns: [] };
}

export async function startNewConversation(): Promise<void> {
  const viewer = await getViewer();
  if (viewer) await clearConversation(viewer.id);
}
