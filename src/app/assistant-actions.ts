"use server";

import { headers } from "next/headers";
import { AIManager, assistantConfigured, assistantUnavailable, type AssistantReply } from "@/server/ai-manager";
import { claimAssistantMessage } from "@/server/assistant-rate-limit";
import { networkAddress } from "@/server/network-address";
import { getViewer } from "@/server/session";

const messageLimit = 1200;

export async function askAssistant(message: string, earlierQuestions: string[], jobReference?: string): Promise<AssistantReply> {
  const question = typeof message === "string" ? message.trim() : "";
  if (!question || question.length > messageLimit) {
    return { status: "error", message: "Enter a question of 1–1,200 characters." };
  }
  if (!assistantConfigured()) return { status: "error", message: assistantUnavailable };

  // Public action. The session, never the chat input, determines access to private lookup sources.
  const viewer = await getViewer();
  const customer = viewer?.role === "customer" ? viewer : null;
  const key = customer ? `account:${customer.id}` : `network:${networkAddress(await headers()).slice(0, 80)}`;
  if (!claimAssistantMessage(key, customer ? 20 : 12)) {
    return { status: "error", message: "Please wait a minute before sending another message." };
  }

  const context = Array.isArray(earlierQuestions) ? earlierQuestions.slice(-4)
    .filter(item => typeof item === "string" && item.length <= messageLimit && item.trim()) : [];
  const reference = typeof jobReference === "string" && jobReference.length <= 80 ? jobReference.toUpperCase() : undefined;
  return new AIManager().answer(customer, [...context, question], reference);
}
