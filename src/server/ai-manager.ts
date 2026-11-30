import "server-only";
import OpenAI, { type ClientOptions } from "openai";
import { toResponseInputItems } from "openai/lib/responses/ResponseInputItems";
import type { FunctionTool, Response, ResponseFormatTextJSONSchemaConfig, ResponseInput, ResponseCreateParamsNonStreaming } from "openai/resources/responses/responses";
import { assistantSources, lookupAssistantContext, publicAssistantSources } from "@/server/assistant-context";
import type { Turn } from "@/server/assistant-history";
import { assistantRules } from "@/server/assistant-rules";
import { checkStaffDraft, isStaff, lookupStaffContext, staffAssistantSources, staffInstructions, type StaffDraft } from "@/server/staff-assistant";
import type { Viewer } from "@/server/session";

const answerStatuses = ["answer", "clarify", "insufficient"] as const;
export type AssistantReply = { status: (typeof answerStatuses)[number] | "error"; message: string; drafts?: StaffDraft[] };

function lookupTool(signedInCustomer: boolean): FunctionTool {
  return {
    type: "function", name: "lookup_mias", strict: true,
    description: "Read published Mias business, service or project information. When customer sources are available, use jobs for current stage and next step, progress for recent job updates, documents for issued quotations and invoices, and updates for what is new on the customer's jobs since their last visit.",
    parameters: {
      type: "object", additionalProperties: false, required: ["source", "reference"],
      properties: {
        source: { type: "string", enum: signedInCustomer ? assistantSources : publicAssistantSources },
        reference: { type: "string", description: "An exact inquiry, job or document reference, or a known project slug or service slug (water, electrical, renewable-energy). Use an empty string for a general lookup. Never guess a reference." },
      },
    },
  };
}

function staffLookupTool(): FunctionTool {
  return {
    type: "function", name: "lookup_mias", strict: true,
    description: "Read Mias workspace facts for staff: staff-jobs, staff-activity, staff-notes (one job only), staff-inquiries, staff-documents, or public business, services and projects.",
    parameters: {
      type: "object", additionalProperties: false, required: ["source", "reference"],
      properties: {
        source: { type: "string", enum: [...staffAssistantSources] },
        reference: { type: "string", description: "An exact job, inquiry or document reference, a search word for staff-jobs, or an empty string. Never guess a reference." },
      },
    },
  };
}

const nullableText = (description: string) => ({ type: ["string", "null"], description });
const draftTool: FunctionTool = {
  type: "function", name: "draft_action", strict: true,
  description: "Prepare (never save) a customer update, a message to the customer, or a job change for staff to review in the job's own form.",
  parameters: {
    type: "object", additionalProperties: false, required: ["action", "reference", "body", "stage", "nextStep", "scope", "reason"],
    properties: {
      action: { type: "string", enum: ["customer-update", "customer-message", "job-change"] },
      reference: { type: "string", description: "The exact JOB- reference." },
      body: nullableText("Text of the update or message, or null for a job change."),
      stage: nullableText("For job-change: assessment, awaiting-quotation, scheduled, in-progress, on-hold, completed or cancelled; otherwise null."),
      nextStep: nullableText("For job-change: the new next step, or null."),
      scope: nullableText("For job-change: new agreed work, or null to keep it."),
      reason: nullableText("For job-change: a short staff-only reason, or null."),
    },
  },
};

const responseFormat: ResponseFormatTextJSONSchemaConfig = {
  type: "json_schema", name: "customer_reply", strict: true,
  schema: {
    type: "object", additionalProperties: false, required: ["status", "message"],
    properties: { status: { type: "string", enum: answerStatuses }, message: { type: "string" } },
  },
};

const openAIDefaultModel = "gpt-6.1-terra";

function assistantConfiguration() {
  const provider = process.env.MIAS_AI_PROVIDER?.trim().toLowerCase() || "deepseek";
  if (provider === "deepseek") {
    const apiKey = process.env.DEEPSEEK_API_KEY?.trim();
    const model = process.env.DEEPSEEK_MODEL?.trim() || "deepseek-flash";
    return apiKey ? { provider, apiKey, model, fallbackModel: undefined } : null;
  }
  if (provider === "openai") {
    const apiKey = process.env.OPENAI_API_KEY?.trim();
    const override = process.env.OPENAI_MODEL?.trim();
    return apiKey ? { provider, apiKey, model: override || openAIDefaultModel,
      fallbackModel: override ? undefined : "gpt-5.4-mini" } : null;
  }
  return null;
}

export const assistantConfigured = () => Boolean(assistantConfiguration());
export const assistantUnavailable = "The assistant is unavailable right now. You can still contact Mias for help.";
const requestFailed = "The assistant could not respond. Please try again or contact Mias for help.";

function parseReply(response: Response, lookedUp: boolean): AssistantReply {
  const reply = JSON.parse(response.output_text) as { status?: unknown; message?: unknown } | null;
  const status = answerStatuses.find(value => value === reply?.status);
  if (!status || typeof reply?.message !== "string" || !reply.message.trim() || reply.message.length > 3500 || (status === "answer" && !lookedUp)) {
    throw new Error("Invalid assistant reply");
  }
  return { status, message: reply.message.trim() };
}

export class AIManager {
  private readonly connection: { client: OpenAI; provider: string; model: string; fallbackModel?: string } | null;

  constructor(transport?: ClientOptions["fetch"]) {
    const configuration = assistantConfiguration();
    this.connection = null;
    if (!configuration) return;

    const { provider, apiKey, model, fallbackModel } = configuration;
    const client = new OpenAI({
      apiKey, fetch: transport, timeout: 15_000, maxRetries: 0,
      ...(provider === "deepseek" ? { baseURL: "https://api.deepseek.com", organization: null, project: null, adminAPIKey: null } : {}),
    });
    this.connection = { client, provider, model, fallbackModel };
  }

  /** Answers the newest question; history holds earlier question/answer pairs, oldest first (ASK-M1). */
  async answer(viewer: Viewer | null, history: Turn[], question: string, jobReference?: string, { staffMode = false }: { staffMode?: boolean } = {}): Promise<AssistantReply> {
    if (!this.connection) return { status: "error", message: assistantUnavailable };

    const { client, provider, model, fallbackModel } = this.connection;
    const input: ResponseInput = [
      ...history.flatMap(turn => [{ role: "user" as const, content: turn.question }, { role: "assistant" as const, content: turn.answer }]),
      { role: "user", content: question },
    ];
    const customer = viewer?.role === "customer";
    // Staff mode only for staff sessions in the workspace; the session decides, never the request (STAFF-AI-1).
    const staff = staffMode && isStaff(viewer);
    const lookup = staff ? staffLookupTool() : lookupTool(customer);
    const tools = staff ? [lookup, draftTool] : [lookup];
    const currentJob = (customer || staff) && jobReference && /^JOB-[A-Z0-9-]{1,76}$/.test(jobReference) ? jobReference : undefined;
    const rules = staff ? `${assistantRules}\n${staffInstructions}` : assistantRules;
    const instructions = currentJob
      ? `${rules}\nFor questions about the currently viewed job, try reference ${currentJob} unless a different reference is given. Verify it through the lookup.`
      : rules;
    const options: ResponseCreateParamsNonStreaming = {
      model, input, tools, max_output_tokens: 800,
      store: provider === "openai" ? false : undefined,
      reasoning: provider === "deepseek" || model === openAIDefaultModel ? { effort: "none" } : undefined,
      instructions, text: { format: responseFormat },
    };

    try {
      let response: Response;
      try {
        response = await client.responses.create(options);
      } catch (error) {
        if (!fallbackModel || !(error instanceof OpenAI.APIError) || error.code !== "model_not_found") throw error;
        options.model = fallbackModel;
        response = await client.responses.create(options);
      }
      if (response.status !== "completed") throw new Error("Incomplete assistant response");
      const calls = response.output.filter(item => item.type === "function_call");
      if (calls.length === 0) return parseReply(response, false);
      if (calls.length > 3) throw new Error("Too many assistant lookups");

      const drafts: StaffDraft[] = [];
      const results: ResponseInput = await Promise.all(calls.map(async call => {
        if (staff && isStaff(viewer) && call.name === draftTool.name) {
          const checked = await checkStaffDraft(viewer, JSON.parse(call.arguments) ?? {});
          if ("draft" in checked) drafts.push(checked.draft);
          return { type: "function_call_output", call_id: call.call_id,
            output: JSON.stringify("draft" in checked ? { draftReady: true, saved: false, note: "Staff will review and save it in the job form." } : checked) };
        }
        if (call.name !== lookup.name) throw new Error("Unknown assistant lookup");
        const args = JSON.parse(call.arguments) as { source?: unknown; reference?: unknown } | null;
        if (typeof args?.reference !== "string" || args.reference.length > 80) throw new Error("Invalid assistant lookup");
        const reference = args.reference.trim();
        if (staff && isStaff(viewer)) {
          const source = staffAssistantSources.find(value => value === args.source);
          if (!source) throw new Error("Invalid assistant lookup");
          const facts = source.startsWith("staff-") ? await lookupStaffContext(viewer, source, reference)
            : await lookupAssistantContext(viewer, source as (typeof publicAssistantSources)[number], reference);
          return { type: "function_call_output", call_id: call.call_id, output: JSON.stringify(facts) };
        }
        const source = assistantSources.find(value => value === args.source);
        if (!source) throw new Error("Invalid assistant lookup");
        const facts = await lookupAssistantContext(viewer, source, reference);
        return { type: "function_call_output", call_id: call.call_id, output: JSON.stringify(facts) };
      }));
      // Continue the lookup within this request without relying on stored provider state.
      const final = await client.responses.create({
        ...options, input: [...input, ...toResponseInputItems(response.output), ...results], tool_choice: "none",
      });
      if (final.status !== "completed") throw new Error("Incomplete assistant response");
      const reply = parseReply(final, true);
      return drafts.length ? { ...reply, drafts: drafts.slice(0, 3) } : reply;
    } catch (error) {
      console.warn("Ask Mias request failed.", provider, error instanceof OpenAI.APIError ? error.status : undefined);
      return { status: "error", message: requestFailed };
    }
  }
}
