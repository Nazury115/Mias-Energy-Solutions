import "server-only";
import { desc, eq, inArray } from "drizzle-orm";
import { getDb } from "@/server/db/client";
import { assistantMessages } from "@/server/db/schema";
import { signatureMatches, signValue } from "@/server/form-token";

// Spec: Ask Mias conversation and job updates (ASK-M1 to ASK-M6).
export type Turn = { question: string; answer: string };
export type SignedTurn = Turn & { issuedAt: number; signature: string };

const savedMessages = 60;
const contextTurns = 6, contextCharacters = 6000, textLimit = 3500;
const visitorLifetime = 24 * 3_600_000;
const purpose = "ask-mias-turn";

/** The newest turns that fit the context budget, oldest first. */
export function boundHistory(turns: Turn[]): Turn[] {
  const kept: Turn[] = [];
  let size = 0;
  for (const turn of turns.slice(-contextTurns).reverse()) {
    size += turn.question.length + turn.answer.length;
    if (size > contextCharacters) break;
    kept.unshift(turn);
  }
  return kept;
}

const payload = (question: string, answer: string, issuedAt: number) => JSON.stringify([issuedAt, question, answer]);

export function signVisitorTurn(question: string, answer: string, issuedAt = Date.now()): SignedTurn {
  return { question, answer, issuedAt, signature: signValue(purpose, payload(question, answer, issuedAt)) };
}

/** Visitor history sent back by the browser: only turns this server signed in the last day are used. */
export function verifiedVisitorHistory(input: unknown, now = Date.now()): Turn[] {
  if (!Array.isArray(input)) return [];
  const turns = input.slice(-20).filter((turn): turn is SignedTurn => typeof turn?.question === "string" && typeof turn?.answer === "string"
    && typeof turn?.signature === "string" && Number.isSafeInteger(turn?.issuedAt)
    && turn.question.length <= textLimit && turn.answer.length <= textLimit
    && now - turn.issuedAt >= 0 && now - turn.issuedAt < visitorLifetime
    && signatureMatches(purpose, payload(turn.question, turn.answer, turn.issuedAt), turn.signature));
  return boundHistory(turns.map(({ question, answer }) => ({ question, answer })));
}

/** A signed-in person's saved conversation, oldest first, as question/answer pairs. */
export async function loadConversation(userId: string): Promise<Turn[]> {
  const rows = await (await getDb()).select({ role: assistantMessages.role, body: assistantMessages.body }).from(assistantMessages)
    .where(eq(assistantMessages.userId, userId)).orderBy(desc(assistantMessages.createdAt)).limit(savedMessages);
  const turns: Turn[] = [];
  let question: string | null = null;
  for (const row of rows.reverse()) {
    if (row.role === "user") question = row.body;
    else if (question !== null) { turns.push({ question, answer: row.body }); question = null; }
  }
  return turns;
}

let lastSavedAt = 0;
export async function saveExchange(userId: string, question: string, answer: string) {
  // Strictly increasing times keep every exchange in order, even when two arrive in the same millisecond.
  const db = await getDb(), at = lastSavedAt = Math.max(Date.now(), lastSavedAt + 2);
  await db.transaction(async tx => {
    // Distinct timestamps keep question-before-answer order stable.
    await tx.insert(assistantMessages).values([
      { userId, role: "user", body: question.slice(0, textLimit), createdAt: new Date(at) },
      { userId, role: "assistant", body: answer.slice(0, textLimit), createdAt: new Date(at + 1) },
    ]);
    const old = await tx.select({ id: assistantMessages.id }).from(assistantMessages).where(eq(assistantMessages.userId, userId))
      .orderBy(desc(assistantMessages.createdAt)).offset(savedMessages);
    if (old.length) await tx.delete(assistantMessages).where(inArray(assistantMessages.id, old.map(row => row.id)));
  });
}

export async function clearConversation(userId: string) {
  await (await getDb()).delete(assistantMessages).where(eq(assistantMessages.userId, userId));
}
