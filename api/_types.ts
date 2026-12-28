// The parts of Vercel's request and response that Fixit uses. Written out here because the @vercel/node package brings
// in about a hundred others that the site never runs.
import type { IncomingMessage, ServerResponse } from "node:http";

export type VercelRequest = IncomingMessage & { query: Record<string, string | string[]>; cookies: Record<string, string>; body: any };
export type VercelResponse = ServerResponse & { status(code: number): VercelResponse; json(body: unknown): VercelResponse; send(body: unknown): VercelResponse };
