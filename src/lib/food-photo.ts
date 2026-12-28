import sharp from "sharp";

// Store one bounded, re-encoded photo. Never retain the original or EXIF/GPS.
export async function foodPhoto(input?: string) {
  if (!input) return null;
  if (input.length > 4_000_000) throw Error("Photo too large");
  const image = sharp(Buffer.from(input, "base64"), { limitInputPixels: 25000000 });
  if (!["jpeg", "png", "webp", "avif", "heif"].includes((await image.metadata()).format ?? "")) {
    throw Error("Unsupported photo");
  }
  return (await image.rotate().resize(720, 720, { fit: "inside", withoutEnlargement: true })
    .jpeg({ quality: 78, mozjpeg: true }).toBuffer()).toString("base64");
}
