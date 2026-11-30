import assert from "node:assert/strict";
import { test } from "node:test";

const { getTransport } = await import("../src/server/mail/transport.ts");

test("Brevo transport sends a plain-text email from the confirmed sender and reports failures without details", async context => {
  process.env.MIAS_EMAIL_TRANSPORT = "brevo";
  process.env.BREVO_API_KEY = "test-brevo-key";
  process.env.MIAS_EMAIL_FROM = "sender@example.test";
  const calls = [];
  context.mock.method(globalThis, "fetch", async (url, init) => { calls.push({ url, init }); return new Response("{}", { status: 201 }); });
  const transport = getTransport();
  assert.equal(transport.name, "brevo");
  await transport.send({ to: "customer@example.test", replyTo: "reply@example.test", subject: "Hello", body: "Line one", idempotencyKey: "job-update:1" });
  assert.equal(calls[0].url, "https://api.brevo.com/v3/smtp/email");
  assert.equal(calls[0].init.headers["api-key"], "test-brevo-key");
  const payload = JSON.parse(calls[0].init.body);
  assert.deepEqual(payload.sender, { email: "sender@example.test", name: "Mias Energy Solutions" });
  assert.deepEqual(payload.to, [{ email: "customer@example.test" }]);
  assert.deepEqual(payload.replyTo, { email: "reply@example.test" });
  assert.equal(payload.textContent, "Line one");

  context.mock.method(globalThis, "fetch", async () => new Response("secret detail customer@example.test", { status: 400 }));
  await assert.rejects(transport.send({ to: "customer@example.test", replyTo: null, subject: "x", body: "y" }), error => !/customer@example/.test(error.message));
  delete process.env.BREVO_API_KEY;
  await assert.rejects(transport.send({ to: "a@example.test", replyTo: null, subject: "x", body: "y" }), /BREVO_API_KEY/);
  process.env.MIAS_EMAIL_TRANSPORT = "dev-inbox";
  assert.equal(getTransport().name, "dev-inbox");
});
