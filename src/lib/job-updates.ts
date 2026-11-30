// Shared by staff forms and server code (spec: Ask Mias conversation and job updates, NOTE-1).
export const updateStyles = {
  standard: "Standard: email the customer about each update",
  daily: "Daily summary: one email each evening (quotations and invoices still sent straight away)",
} as const;
export type UpdateStyle = keyof typeof updateStyles;
export const isUpdateStyle = (value: string): value is UpdateStyle => Object.hasOwn(updateStyles, value);

/** Customer-visible job events that count as news for the customer. */
export const customerNewsKinds = ["message", "update", "progress", "attachment", "document"] as const;
export const newsLabels: Record<string, string> = {
  message: "Message from Mias", update: "Progress update", progress: "Job details updated",
  attachment: "File shared", document: "Document issued",
};
