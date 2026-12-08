import axios from "axios";
export const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || "/api/v1",
  withCredentials: true,
  timeout: 15000,
});
let access = "";
let pending: Promise<string> | undefined;
export function remember(token: string) {
  access = token;
}
export function refresh() {
  if (pending) return pending;
  async function rotate() {
    const { data } = await api.post<{ accessToken: string }>("/auth/refresh");
    remember(data.accessToken);
    return data.accessToken;
  }
  // Same-origin tabs share the refresh cookie. Wait for the previous tab's
  // rotation to finish so this request carries the replacement cookie.
  const locks = globalThis.navigator?.locks;
  pending = Promise.resolve(
    locks ? locks.request("careerforge-session-refresh", rotate) : rotate(),
  ).finally(() => {
    pending = undefined;
  });
  return pending;
}
function usesAccessToken(url: string | undefined) {
  return !url?.startsWith("/auth/") || url === "/auth/logout-all";
}
api.interceptors.request.use((config) => {
  if (access && usesAccessToken(config.url))
    config.headers.Authorization = "Bearer " + access;
  return config;
});
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const request = error.config;
    if (
      error.response?.status !== 401 ||
      !request ||
      request.retried ||
      !usesAccessToken(request.url)
    )
      throw error;
    request.retried = true;
    if (!access || request.headers.get("Authorization") === "Bearer " + access)
      await refresh();
    return api.request(request);
  },
);
export async function openApiStream(
  path: string,
  data: unknown,
  signal: AbortSignal,
) {
  const base = (api.defaults.baseURL || "/api/v1").replace(/\/$/, "");
  const send = () => {
    signal.throwIfAborted();
    return fetch(base + path, {
      method: "POST",
      signal,
      credentials: "include",
      headers: {
        Authorization: "Bearer " + access,
        "Content-Type": "application/json",
        Accept: "text/event-stream",
      },
      body: JSON.stringify(data),
    });
  };
  if (!access) await refresh();
  const initial = await send();
  if (initial.status !== 401) return initial;
  await initial.body?.cancel();
  await refresh();
  return send();
}
export function explain(error: unknown) {
  if (!axios.isAxiosError(error)) return "Something went wrong. Try again.";
  if (typeof error.response?.data?.message === "string")
    return error.response.data.message;
  switch (error.response?.status) {
    case 400:
      return "Check the fields and try again.";
    case 401:
      return "Check your sign-in details.";
    case 403:
      return error.response?.data?.error === "INVALID_CURRENT_PASSWORD"
        ? "The current password is incorrect or has not been set."
        : "Access denied.";
    case 404:
      return "This item is no longer available.";
    case 409:
      return error.response?.data?.error === "ACCOUNT_CONFLICT"
        ? "An account already uses that email."
        : "This item changed. Refresh and try again.";
    case 429:
      return "Too many attempts. Try again in a minute.";
    default:
      return "The service is unavailable. Please try again.";
  }
}
