import type { ZodType } from "zod";
export const login: ZodType<{email: string, password: string}>;
export const register: ZodType<{email: string, password: string, name: string}>;
export const profile: ZodType<{name: string, desiredRole: string}>;
