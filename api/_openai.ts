import { createHash } from "node:crypto";
import type { ApiIdentity } from "./_supabase.js";

export type JsonSchema = Record<string, unknown>;

function outputText(result: any) {
  for (const item of result.output ?? []) for (const content of item.content ?? []) if (content.type === "output_text" && content.text) return content.text;
  return "";
}

export async function structuredResponse(input: { identity: ApiIdentity; name: string; instructions: string; schema: JsonSchema; payload: unknown; imageDataUrl?: string; imageDataUrls?: string[] }) {
  if (!process.env.OPENAI_API_KEY) throw new Error("OPENAI_NOT_CONFIGURED");
  const model = process.env.OPENAI_MODEL ?? "gpt-5.6-sol";
  const content: any[] = [{ type: "input_text", text: JSON.stringify(input.payload) }];
  const images = input.imageDataUrls?.length ? input.imageDataUrls : input.imageDataUrl ? [input.imageDataUrl] : [];
  for (const imageDataUrl of images) content.push({ type: "input_image", image_url: imageDataUrl, detail: "auto" });
  const openai = await fetch("https://api.openai.com/v1/responses", { method: "POST", headers: { authorization: `Bearer ${process.env.OPENAI_API_KEY}`, "content-type": "application/json" }, body: JSON.stringify({
    model, store: false, safety_identifier: createHash("sha256").update(input.identity.userId).digest("hex"), reasoning: { effort: "low" },
    instructions: input.instructions, input: [{ role: "user", content }],
    text: { verbosity: "low", format: { type: "json_schema", name: input.name, strict: true, schema: input.schema } }
  }) });
  if (!openai.ok) throw new Error(`OPENAI_${openai.status}`);
  const raw = await openai.json(); const text = outputText(raw);
  if (!text) throw new Error("OPENAI_EMPTY_RESPONSE");
  return { result: JSON.parse(text), model, responseId: raw.id as string | undefined };
}

export function validatePhoto(value: unknown) {
  if (!value) return undefined;
  const photo = String(value); const match = /^data:(image\/(?:jpeg|png|webp));base64,([a-z0-9+/=]+)$/i.exec(photo);
  if (!match) throw new Error("PHOTO_FORMAT_INVALID");
  if (Buffer.byteLength(match[2], "base64") > 4_000_000) throw new Error("PHOTO_TOO_LARGE");
  return photo;
}
