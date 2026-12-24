import axios, { AxiosError, type AxiosAdapter } from "axios";
import { isDemo } from "./demo";
import { supabase } from "./supabase";

export const api = axios.create({ baseURL: "/api", timeout: 20_000 });

// Demo mode: answer from the sample data in this tab instead of calling the server.
const demoAdapter: AxiosAdapter = async (config) => {
  const { http } = await import("../demo/backend");
  const body = typeof config.data === "string" && config.data ? JSON.parse(config.data) : config.data ?? {};
  const answer = await http((config.method ?? "get").toUpperCase(), String(config.url), body, config.params ?? {});
  const response = { data: answer.data, status: answer.status, statusText: "", headers: {}, config };
  if (answer.status >= 400) throw new AxiosError(answer.data?.error ?? "Demo request failed", "ERR_DEMO", config, null, response);
  return response;
};

api.interceptors.request.use(async (config) => {
  if (isDemo()) { config.adapter = demoAdapter; return config; }
  const { data } = await supabase.auth.getSession();
  if (data.session?.access_token) config.headers.Authorization = `Bearer ${data.session.access_token}`;
  return config;
});
