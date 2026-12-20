
import { randomUUID } from "node:crypto";
import path from "node:path";
import supabase from "../config/supabase.js";

const BUCKET = "campusdrive-files";
const DEFAULT_URL_EXPIRY = 10 * 60;

// Upload file to Supabase
export const uploadToSupabase = async (userId, file) => {
  const extension = path.extname(file.originalname).toLowerCase();

  const storagePath = `${userId}/${randomUUID()}${extension}`;

  const { data, error } = await supabase.storage
    .from(BUCKET)
    .upload(storagePath, file.buffer, {
      contentType: file.mimetype,
      upsert: false
    });

  if (error) {
    throw error;
  }

  return data.path;
};

// Generate a signed URL.
// If downloadFileName is provided, Supabase forces a file download.
// Without it, the URL can be used for inline previews.
export const createDownloadUrl = async (
  storagePath,
  expiresInSeconds = DEFAULT_URL_EXPIRY,
  downloadFileName = null
) => {
  const expiry = Math.max(
    1,
    Math.floor(Number(expiresInSeconds))
  );

  const options = downloadFileName
    ? { download: downloadFileName }
    : undefined;

  const { data, error } = await supabase.storage
    .from(BUCKET)
    .createSignedUrl(storagePath, expiry, options);

  if (error) {
    console.error("Supabase download URL error:", {
      bucket: BUCKET,
      storagePath,
      error
    });

    throw error;
  }

  return data.signedUrl;
};

// Delete file from Supabase
export const deleteFromSupabase = async (storagePath) => {
  const { error } = await supabase.storage
    .from(BUCKET)
    .remove([storagePath]);

  if (error) {
    throw error;
  }
};
