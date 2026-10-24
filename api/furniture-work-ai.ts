import { createHash } from "node:crypto";
import type { VercelRequest, VercelResponse } from "@vercel/node";
import { requireIdentity, statusFor } from "./_supabase.js";
import { enforceRequestPolicy, recordSecurityEvent } from "./_security.js";
import { structuredResponse, validatePhoto, type JsonSchema } from "./_openai.js";

const str = { type: "string" };
const arr = (items: unknown) => ({ type: "array", items });
const object = (properties: Record<string, unknown>): JsonSchema => ({
  type: "object",
  additionalProperties: false,
  properties,
  required: Object.keys(properties),
});

const workTypes = ["repair", "assembly", "installation", "repair_and_installation"] as const;

const schema = object({
  workType: { type: "string", enum: workTypes },
  installationArea: { type: "string", enum: ["kitchen", "bedroom", "living_room", "office", "bathroom", "outdoor", "other"] },
  title: str,
  furnitureType: str,
  damageClassification: arr(str),
  scope: str,
  visualObservations: arr(str),
  dimensions: arr(object({
    name: str,
    value: str,
    confidence: { type: "string", enum: ["observed", "estimated", "client_required"] },
  })),
  siteAssessment: object({
    unitSupplyStatus: { type: "string", enum: ["purchased_on_site", "ordered", "not_yet_purchased", "unknown"] },
    partsCompleteness: { type: "string", enum: ["complete", "incomplete", "unknown"] },
    siteSurveyRequired: { type: "boolean" },
    roomConditions: arr(str),
    surfaceAndSubstrateChecks: arr(str),
    servicesAndObstructions: arr(str),
    accessConstraints: arr(str),
    artisanVerificationChecklist: arr(str),
  }),
  constructionNotes: str,
  finishSpecification: str,
  deliverables: arr(str),
  productionStages: arr(object({
    title: str,
    description: str,
    targetDayOffset: { type: "integer", minimum: 0 },
    acceptanceCriteria: str,
    requiredEvidence: str,
  })),
  billOfMaterials: arr(object({
    category: str,
    itemName: str,
    specification: str,
    quantity: { type: "number", exclusiveMinimum: 0 },
    unit: str,
    wastePercent: { type: "number", minimum: 0, maximum: 100 },
    supplierNote: str,
  })),
  safetyConsiderations: arr(str),
  assumptions: arr(str),
  clarificationQuestions: arr(str),
  confidence: { type: "number", minimum: 0, maximum: 1 },
});

function photoBytes(photo: string) {
  return Buffer.byteLength(photo.slice(photo.indexOf(",") + 1), "base64");
}

export default async function handler(request: VercelRequest, response: VercelResponse) {
  const policy = enforceRequestPolicy(request, response, 8, 4_300_000);
  if (!policy.allowed) return;
  try {
    if (request.method !== "POST") return response.status(405).json({ error: "Method not allowed" });
    const identity = await requireIdentity(request);
    const description = String(request.body?.description ?? "").trim().slice(0, 8000);
    if (description.length < 10) return response.status(400).json({ error: "Describe the furniture and the work required." });

    const requestedWorkType = workTypes.includes(request.body?.workType) ? request.body.workType : "repair";
    const suppliedPhotos: unknown[] = Array.isArray(request.body?.photos) ? request.body.photos : request.body?.photo ? [request.body.photo] : [];
    if (suppliedPhotos.length < 1 || suppliedPhotos.length > 4) return response.status(400).json({ error: "Upload between one and four site or furniture photos." });
    const photos: string[] = suppliedPhotos.map((photo: unknown) => validatePhoto(photo)).filter((photo: string | undefined): photo is string => Boolean(photo));
    if (photos.reduce((total: number, photo: string) => total + photoBytes(photo), 0) > 3_100_000) {
      return response.status(400).json({ error: "The combined photos are too large. Use four or fewer compressed images." });
    }

    const photoFingerprints = photos.map((photo: string) => createHash("sha256").update(photo).digest("hex"));
    const payload = {
      clientDescription: description,
      requestedWorkType,
      photoCount: photos.length,
      photoViews: "Photos may show the furniture units, packaging, hardware, room, walls, floor, services, access route or existing damage.",
      market: "South Africa",
      purpose: "furniture repair, assembly or fitted-installation work-card draft",
    };
    const generated = await structuredResponse({
      identity,
      name: "furniture_work_card",
      schema,
      payload,
      imageDataUrls: photos,
      instructions: `You scope furniture repair, assembly and fitted installation work for South African clients and verified artisans. Analyse all supplied views together. Requests may include pre-purchased flat-pack furniture, kitchen base or wall units, bedroom cupboards and wardrobes, office units, shelving, built-ins, or furniture needing repair before installation.

Respect the requested work type unless the evidence clearly indicates a combined repair-and-installation job. For assembly or installation, distinguish client-supplied units from additional consumables and fittings. Assess only visible conditions. Create an unpriced, editable bill of materials that can include fixings, anchors, brackets, fillers, trims, sealants, shims and protection materials, but never assume a fixing specification from an image.

Never claim exact dimensions, wall or substrate suitability, concealed service locations, structural capacity, product completeness, material identity, code compliance or safety from photographs. Mark measurements as observed, estimated or client_required. Require an artisan site survey before pricing or work wherever site measurements, anchoring, load, plumbing, electrical, gas, waterproofing, access, supplied parts or wall conditions matter. Qualified trades must address regulated services. Include photo-evidence milestones, snagging and client handover. BOM quantities are planning estimates with zero prices; the artisan must inspect, adjust, price and approve them. Return only the strict schema.`,
    });
    const persistedOutput = { ...generated.result, photoCount: photos.length };
    const fingerprint = createHash("sha256").update(JSON.stringify({ payload, photoFingerprints })).digest("hex");
    const { data, error } = await identity.supabase.rpc("save_commissioning_ai_draft", {
      p_description: description,
      p_photo_used: true,
      p_output: persistedOutput,
      p_model: generated.model,
      p_prompt_version: "furniture-work-card-v2",
      p_input_fingerprint: fingerprint,
      p_openai_response_id: generated.responseId ?? null,
    });
    if (error) throw new Error(error.message);
    await recordSecurityEvent(identity, {
      ...policy,
      category: "ai",
      action: "furniture.work_card.generated",
      outcome: "success",
      resourceType: "furniture_project",
      resourceId: String(data?.projectId ?? ""),
      metadata: { model: generated.model, promptVersion: "furniture-work-card-v2", workType: generated.result.workType, photoCount: photos.length },
    });
    return response.json({ result: persistedOutput, artifact: data, model: generated.model, correlationId: policy.correlationId });
  } catch (error) {
    const failure = statusFor(error);
    return response.status(failure.status === 500 && error instanceof Error && /PHOTO_/.test(error.message) ? 400 : failure.status).json({ error: failure.message, correlationId: policy.correlationId });
  }
}
