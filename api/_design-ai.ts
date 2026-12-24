import { randomUUID } from "node:crypto";
import type { VercelRequest, VercelResponse } from "@vercel/node";
import { requireIdentity, statusFor, type ApiIdentity } from "./_supabase.js";
import { enforceRequestPolicy, recordSecurityEvent } from "./_security.js";
import { structuredResponse, type JsonSchema } from "./_openai.js";

// Kitchen and suit requests: work card (OpenAI language model) and mockup (OpenAI image-generation model).
// Photos and mockups live in the private "design-media" bucket; the browser never sends image bytes here.

const BUCKET = "design-media";
const str = { type: "string" };
const arr = (items: unknown) => ({ type: "array", items });
const object = (properties: Record<string, unknown>): JsonSchema => ({ type: "object", additionalProperties: false, properties, required: Object.keys(properties) });

const workCardSchema = object({
  title: str,
  scope: str,
  whatThePhotosShow: arr(str),
  unitsToFit: arr(object({ item: str, quantity: { type: "number", minimum: 0 }, note: str })),
  fixingsAndConsumables: arr(object({ item: str, quantity: str, note: str })),
  touchUps: arr(str),
  installerSiteChecks: arr(str),
  risks: arr(str),
  questionsForBuyer: arr(str),
  confidence: { type: "number", minimum: 0, maximum: 1 },
});

const startingPointText: Record<string, string> = {
  new_install: "new kitchen: precut units still to be bought, installer fits them",
  units_bought: "precut units already bought, installer assembles and fits them",
  repair: "existing kitchen needs repairs and touch-ups",
};

type AiRequest = {
  id: string; category: "kitchen" | "suit"; startingPoint: string | null; title: string; description: string;
  wallLengthM: number | null; unitCount: number | null; selections: Record<string, { name: string; hint: string }>;
  measurements: Record<string, unknown>; photoPaths: string[]; mockupCount: number;
};

async function loadRequest(identity: ApiIdentity, requestId: string) {
  const { data, error } = await identity.supabase.rpc("get_design_request_for_ai", { p_request_id: requestId });
  if (error) throw new Error(error.message);
  return data as AiRequest;
}

async function downloadPhoto(identity: ApiIdentity, path: string) {
  const { data, error } = await identity.supabase.storage.from(BUCKET).download(path);
  if (error || !data) throw new Error("PHOTO_NOT_FOUND");
  const bytes = Buffer.from(await data.arrayBuffer());
  const type = data.type && data.type.startsWith("image/") ? data.type : "image/jpeg";
  return { bytes, type };
}

async function workCard(identity: ApiIdentity, request: AiRequest) {
  if (request.category !== "kitchen") throw new Error("WORK_CARD_KITCHEN_ONLY");
  const photos = await Promise.all(request.photoPaths.slice(0, 4).map((path) => downloadPhoto(identity, path)));
  if (!photos.length) throw new Error("PHOTO_REQUIRED");
  const payload = {
    request: request.title,
    startingPoint: startingPointText[request.startingPoint ?? ""] ?? request.startingPoint,
    buyerNotes: request.description,
    wallLengthMetres: request.wallLengthM,
    unitCountGivenByBuyer: request.unitCount,
    chosenFinish: Object.fromEntries(Object.entries(request.selections).map(([key, value]) => [key, value.name])),
    market: "South Africa",
  };
  const generated = await structuredResponse({
    identity,
    name: "kitchen_install_work_card",
    schema: workCardSchema,
    payload,
    imageDataUrls: photos.map((photo) => `data:${photo.type};base64,${photo.bytes.toString("base64")}`),
    instructions: `You draft a work card for a kitchen installer in South Africa. Most kitchen cupboards now arrive precut (flat-pack), so the installer's job is assembly, levelling, fixing to walls, fitting worktops, sinks, doors and handles, and finishing touch-ups; repairs cover hinges, doors, drawers, edging, worktop damage and similar.
Use only what the photos and the buyer's notes show. Never state exact measurements, wall strength, hidden pipes or wiring, or a price. Plumbing, electrical and gas connections need a qualified trade and must be listed as a site check, not as installer work. Keep every list short (at most 6 items) and plain. Quantities of fixings are rough planning estimates. Return only the schema.`,
  });
  const { error } = await identity.supabase.rpc("save_design_work_card", { p_request_id: request.id, p_work_card: generated.result, p_model: generated.model });
  if (error) throw new Error(error.message);
  return { workCard: generated.result, model: generated.model };
}

function mockupPrompt(request: AiRequest, editingPhoto: boolean) {
  const pick = (key: string) => request.selections[key]?.hint;
  if (request.category === "suit") {
    return `A realistic studio catalogue photograph of ${pick("style") ?? "a tailored suit"}, made in ${pick("fabric") ?? "wool"}, shown on a headless tailor's mannequin against a plain light grey background. Full length, front view, natural fabric texture, soft even lighting. No people, no faces, no text, no logos or labels.`;
  }
  const finish = [pick("tier"), pick("door"), pick("worktop"), pick("handle")].filter(Boolean).join(", ");
  const length = request.wallLengthM ? `about ${request.wallLengthM} metres long` : "along the main wall";
  if (editingPhoto) {
    return `Edit this photo to show the same room with a newly installed straight run of kitchen cupboards ${length}: ${finish}. Base units with a worktop and a sink, and wall units above where there is space. Keep the room's walls, windows, doors, floor, ceiling, lighting and camera angle exactly as they are. It must look like an ordinary phone photo of a real South African home, not a render. No people, no text, no logos.`;
  }
  return `A realistic phone photo of a modest South African home kitchen with a newly installed straight run of kitchen cupboards ${length}: ${finish}. Base units with a worktop and a sink, wall units above. Natural daylight, eye-level view. Not a glossy render. No people, no text, no logos.`;
}

// Rough cost in US dollars from published per-token rates; the OpenAI dashboard is the source of truth.
function estimateCost(usage: any) {
  if (!usage) return null;
  const imageIn = Number(usage.input_tokens_details?.image_tokens ?? 0);
  const textIn = Number(usage.input_tokens_details?.text_tokens ?? Math.max(0, Number(usage.input_tokens ?? 0) - imageIn));
  const out = Number(usage.output_tokens ?? 0);
  return Math.round(((imageIn * 8 + textIn * 5 + out * 30) / 1_000_000) * 10_000) / 10_000;
}

async function mockup(identity: ApiIdentity, request: AiRequest) {
  if (!process.env.OPENAI_API_KEY) throw new Error("OPENAI_NOT_CONFIGURED");
  if (request.category === "kitchen" && request.startingPoint === "repair") throw new Error("MOCKUP_NOT_FOR_REPAIRS");
  const reserve = await identity.supabase.rpc("reserve_design_mockup", { p_request_id: request.id });
  if (reserve.error) throw new Error(reserve.error.message);

  const model = process.env.OPENAI_IMAGE_MODEL ?? "gpt-image-2.6-sunburst";
  const quality = process.env.OPENAI_IMAGE_QUALITY ?? "medium";
  const size = request.category === "suit" ? "1024x1536" : "1536x1024";
  const photoPath = request.category === "kitchen" ? request.photoPaths[0] : undefined;
  const prompt = mockupPrompt(request, Boolean(photoPath));
  const headers = { authorization: `Bearer ${process.env.OPENAI_API_KEY}` };

  let result: Response;
  if (photoPath) {
    const photo = await downloadPhoto(identity, photoPath);
    const form = new FormData();
    form.append("model", model);
    form.append("prompt", prompt);
    form.append("size", size);
    form.append("quality", quality);
    form.append("output_format", "jpeg");
    form.append("output_compression", "80");
    form.append("n", "1");
    form.append("image", new Blob([new Uint8Array(photo.bytes)], { type: photo.type }), `room.${photo.type.split("/")[1] ?? "jpg"}`);
    result = await fetch("https://api.openai.com/v1/images/edits", { method: "POST", headers, body: form });
  } else {
    result = await fetch("https://api.openai.com/v1/images/generations", {
      method: "POST",
      headers: { ...headers, "content-type": "application/json" },
      body: JSON.stringify({ model, prompt, size, quality, output_format: "jpeg", output_compression: 80, n: 1 }),
    });
  }
  if (!result.ok) {
    const detail = await result.json().catch(() => ({}));
    const code = String(detail?.error?.code ?? detail?.error?.type ?? "").replace(/[^a-z0-9_]/gi, "").slice(0, 60);
    throw new Error(`OPENAI_IMAGE_${result.status}${code ? `_${code}` : ""}`);
  }
  const body = await result.json();
  const b64 = body?.data?.[0]?.b64_json;
  if (!b64) throw new Error("OPENAI_IMAGE_EMPTY");
  const path = `${identity.userId}/mockups/${randomUUID()}.jpg`;
  const upload = await identity.supabase.storage.from(BUCKET).upload(path, Buffer.from(b64, "base64"), { contentType: "image/jpeg" });
  if (upload.error) throw new Error(`STORAGE_${upload.error.message}`);
  const cost = estimateCost(body.usage);
  const recorded = await identity.supabase.rpc("record_design_mockup", {
    p_request_id: request.id, p_storage_path: path, p_model: model, p_quality: quality, p_size: size, p_used_photo: Boolean(photoPath),
    p_input_tokens: body.usage?.input_tokens ?? null, p_output_tokens: body.usage?.output_tokens ?? null, p_est_cost_usd: cost,
  });
  if (recorded.error) throw new Error(recorded.error.message);
  return { mockupId: recorded.data, path, model, estCostUsd: cost };
}

export default async function handler(request: VercelRequest, response: VercelResponse) {
  const policy = enforceRequestPolicy(request, response, 10, 8_000);
  if (!policy.allowed) return;
  try {
    if (request.method !== "POST") return response.status(405).json({ error: "Method not allowed" });
    const identity = await requireIdentity(request);
    const action = String(request.body?.action ?? "");
    const requestId = String(request.body?.requestId ?? "");
    if (!/^[0-9a-f-]{36}$/i.test(requestId)) return response.status(400).json({ error: "INVALID_REQUEST" });
    const designRequest = await loadRequest(identity, requestId);
    let result: unknown;
    if (action === "work_card") result = await workCard(identity, designRequest);
    else if (action === "mockup") result = await mockup(identity, designRequest);
    else return response.status(400).json({ error: "Unsupported action" });
    await recordSecurityEvent(identity, { ...policy, category: "ai", action: `design.${action}`, outcome: "success", resourceType: "design_request", resourceId: requestId, metadata: { category: designRequest.category } });
    return response.json({ result, correlationId: policy.correlationId });
  } catch (error) {
    const failure = statusFor(error);
    const message = failure.message;
    const status = /^(MOCKUP_|PHOTO_|INVALID_|WORK_CARD_)/.test(message) ? 400 : /^OPENAI_IMAGE_4/.test(message) ? 502 : failure.status;
    return response.status(status).json({ error: message, correlationId: policy.correlationId });
  }
}
