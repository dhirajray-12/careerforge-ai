import { z } from "zod";
export function enabled(feature: string) {
  return (
    !!process.env.CF_AI_URL &&
    (process.env.CF_AI_SECRET?.length ?? 0) >= 32 &&
    process.env["CF_" + feature] === "1"
  );
}
export async function service(
  path: string,
  body: unknown,
  signal?: AbortSignal,
  ms = 8000,
) {
  const url = new URL(path, process.env.CF_AI_URL);
  if (
    url.protocol !== "https:" &&
    !(
      url.protocol === "http:" &&
      ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)
    )
  )
    throw new Error("AI service requires TLS or loopback");
  const timeout = AbortSignal.timeout(ms);
  const r = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + process.env.CF_AI_SECRET,
    },
    body: JSON.stringify(body),
    redirect: "error",
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
  });
  if (!r.ok) throw new Error("AI service unavailable");
  return r;
}
export async function postLab<T>(
  path: string,
  body: unknown,
  schema: z.ZodType<T>,
  signal?: AbortSignal,
  ms?: number,
) {
  return schema.parse(await (await service(path, body, signal, ms)).json());
}
