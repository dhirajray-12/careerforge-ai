import axios from "axios";
export const api=axios.create({baseURL:import.meta.env.VITE_API_BASE_URL || "/api/v1",withCredentials:true,timeout:15000});
let access="";
let pending:Promise<string> | undefined;
export function remember(token:string) { access=token; }
export function refresh() {
  pending ??= api.post<{accessToken:string}>("/auth/refresh").then(({data})=>{
    remember(data.accessToken);
    return data.accessToken;
  }).finally(()=>{pending=undefined;});
  return pending;
}
api.interceptors.request.use(config=>{
  if(access && !config.url?.startsWith("/auth/")) config.headers.Authorization="Bearer "+access;
  return config;
});
api.interceptors.response.use(response=>response,async error=>{
  const request=error.config;
  if(error.response?.status!==401 || !request || request.retried || request.url?.startsWith("/auth/")) throw error;
  request.retried=true;
  await refresh();
  return api.request(request);
});
export function explain(error:unknown) {
  if (!axios.isAxiosError(error)) return "Something went wrong. Try again.";
  switch(error.response?.status) {
    case 400:return "Check the fields and try again.";
    case 401:return "Check your sign-in details.";
    case 409:return "An account already uses that email.";
    case 429:return "Too many attempts. Try again in a minute.";
    default:return "The service is unavailable. Please try again.";
  }
}
