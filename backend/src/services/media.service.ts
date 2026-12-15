import sharp from "sharp";
import { v2 as cloudinary } from "cloudinary";
import type { Config } from "../config/env.js";
import { Media } from "../models/index.js";
import { hash, token } from "../utils/security.js";
import { fail } from "../utils/http.js";
export function configureMedia(config: Config) {
  cloudinary.config({
    cloud_name: config.CLOUDINARY_CLOUD_NAME,
    api_key: config.CLOUDINARY_API_KEY,
    api_secret: config.CLOUDINARY_API_SECRET,
    secure: true,
  });
}
export async function cleanImage(buffer: Buffer) {
  try {
    const metadata = await sharp(buffer, {
      limitInputPixels: 25000000,
    }).metadata();
    if (
      !["jpeg", "png", "webp"].includes(metadata.format ?? "") ||
      (metadata.pages ?? 1) > 1
    )
      return fail(
        400,
        "INVALID_IMAGE",
        "Choose a JPEG, PNG or WebP photograph.",
      );
    return await sharp(buffer, { limitInputPixels: 25000000 })
      .rotate()
      .resize(1600, 1600, { fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 82 })
      .toBuffer();
  } catch (error) {
    if (error instanceof Error && error.name === "HttpError") throw error;
    return fail(
      400,
      "INVALID_IMAGE",
      "This file could not be read as a safe photograph.",
    );
  }
}
export async function uploadImage(
  buffer: Buffer,
  config: Config,
  purpose: "report" | "resolution" = "report",
) {
  if (
    !config.CLOUDINARY_API_SECRET ||
    !config.CLOUDINARY_CLOUD_NAME ||
    !config.CLOUDINARY_API_KEY
  )
    return fail(
      503,
      "MEDIA_UNAVAILABLE",
      "Photo storage is unavailable. You can continue without a photo.",
    );
  const clean = await cleanImage(buffer);
  const result = await new Promise<any>((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        type: "authenticated",
        resource_type: "image",
        folder: "campusfix",
        format: "jpg",
        timeout: 15000,
      },
      (error, result) => (error ? reject(error) : resolve(result)),
    );
    stream.end(clean);
  });
  const ownership = token();
  try {
    const media = await Media.create({
      cloudId: result.public_id,
      ownerHash: hash(ownership),
      bytes: clean.length,
      purpose,
    });
    return { mediaId: String(media._id), mediaToken: ownership };
  } catch (error) {
    await deleteMedia(result.public_id).catch(() => undefined);
    throw error;
  }
}
export function mediaUrl(cloudId: string) {
  return cloudinary.utils.private_download_url(cloudId, "jpg", {
    resource_type: "image",
    type: "authenticated",
    expires_at: Math.floor(Date.now() / 1000) + 60,
    attachment: false,
  });
}
export async function deleteMedia(cloudId: string) {
  await cloudinary.uploader.destroy(cloudId, {
    type: "authenticated",
    resource_type: "image",
    invalidate: true,
  });
}
