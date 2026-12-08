import { z } from "zod";

const email = z.string().trim().email().max(254).toLowerCase();
const password = z.string().min(12).refine(value => new TextEncoder().encode(value).length <= 72, "Use at most 72 UTF-8 bytes");
export const login = z.object({ email, password }).strict();
export const profile = z.object({ name: z.string().trim().min(1).max(80), desiredRole: z.string().trim().max(100) }).strict();
export const register = login.extend({ name: profile.shape.name });
