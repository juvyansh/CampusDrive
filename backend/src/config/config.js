
import "dotenv/config";

if (!process.env.JWT_SECRET) {
  throw new Error("JWT_SECRET is missing from environment variables");
}

export const config = Object.freeze({
  PORT: Number(process.env.PORT) || 5050,

  MONGODB_URI: process.env.MONGODB_URI,

  SUPABASE_URL: process.env.SUPABASE_URL,
  SUPABASE_SECRET_KEY: process.env.SUPABASE_SECRET_KEY,

  JWT_SECRET: process.env.JWT_SECRET,

  ROLL_NO: process.env.ROLL_NO || "REPLACE_WITH_YOUR_ROLL_NUMBER",
  PROBLEM_NUMBER: 3,

  TENANT_QUOTA_BYTES: 15 * 1024 * 1024,
  SHARE_LINK_EXPIRY_MS: 10 * 60 * 1000,
  MAX_VERSIONS: 3,

  ALLOWED_EXTENSIONS: Object.freeze([
    ".pdf",
    ".png",
    ".jpg",
    ".docx"
  ]),

  FRONTEND_URL:
    process.env.FRONTEND_URL || "http://localhost:5173"
});
