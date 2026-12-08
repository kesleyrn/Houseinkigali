import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import { ApiError } from "./api-errors.js";

const localSecret = crypto.randomBytes(32).toString("hex");

function getSecret() {
  const secret = process.env.JWT_SECRET || (!process.env.VERCEL ? localSecret : "");
  if (!secret) {
    throw new ApiError(503, "JWT_SECRET must be configured for admin access.");
  }
  return secret;
}

export function ensureAdminAuthConfigured() {
  getSecret();
}

export function createAdminToken(admin) {
  return jwt.sign({ id: admin.id, email: admin.email }, getSecret(), { expiresIn: "8h" });
}

export function requireAdmin(request) {
  const authorization = request.headers.get("authorization") || "";
  const [scheme, token, extra] = authorization.split(" ");
  if (scheme !== "Bearer" || !token || extra) {
    throw new ApiError(401, "Missing or invalid Authorization.");
  }

  const secret = getSecret();
  try {
    return jwt.verify(token, secret);
  } catch {
    throw new ApiError(401, "Invalid token.");
  }
}
