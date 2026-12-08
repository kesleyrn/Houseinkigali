"use client";

import { upload } from "@vercel/blob/client";

const allowedTypes = new Set([
  "image/avif",
  "image/gif",
  "image/jpeg",
  "image/png",
  "image/webp",
]);

function isLocalDevelopment() {
  return typeof window !== "undefined" &&
    ["localhost", "127.0.0.1", "::1"].includes(window.location.hostname);
}

async function readUploadResponse(response) {
  const result = await response.json();
  if (!response.ok) {
    throw new Error(result.error || "Unable to upload property photos.");
  }
  return result;
}

export async function uploadPropertyImages(files, { adminToken } = {}) {
  if (files.length === 0) return [];
  if (files.length > 20) {
    throw new Error("Choose no more than 20 images.");
  }

  for (const file of files) {
    if (!allowedTypes.has(file.type)) {
      throw new Error("Only JPEG, PNG, WebP, GIF, and AVIF images are allowed.");
    }
    if (file.size > 8 * 1024 * 1024) {
      throw new Error("Each image must be 8 MB or smaller.");
    }
  }

  const configResponse = await fetch("/api/blob-upload");
  const config = await readUploadResponse(configResponse);
  if (config.mode === "local" && isLocalDevelopment()) {
    const formData = new FormData();
    files.forEach((file) => formData.append("files", file));
    const response = await fetch("/api/blob-upload", { method: "POST", body: formData });
    return readUploadResponse(response);
  }

  return Promise.all(files.map(async (file) => {
    const filename = file.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-120);
    const blob = await upload(`properties/${crypto.randomUUID()}-${filename}`, file, {
      access: "public",
      handleUploadUrl: "/api/blob-upload",
      ...(adminToken ? { headers: { Authorization: `Bearer ${adminToken}` } } : {}),
    });
    return { url: blob.url, pathname: blob.pathname };
  }));
}
