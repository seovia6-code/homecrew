/**
 * `User.avatar` is either a plain image URL (customers, staff) or a JSON string
 * for traders: { companyName, specialization, licenseNumber, picture }.
 */
export function getAvatarUrl(avatar: string | null | undefined): string | null {
  if (!avatar) return null;
  if (!avatar.startsWith("{")) return avatar;
  try {
    const picture = (JSON.parse(avatar) as { picture?: unknown }).picture;
    return typeof picture === "string" && picture ? picture : null;
  } catch {
    return null;
  }
}

/** Returns the new `User.avatar` value with the photo replaced, keeping trader JSON fields. */
export function setAvatarUrl(avatar: string | null | undefined, url: string | null): string | null {
  if (avatar?.startsWith("{")) {
    try {
      return JSON.stringify({ ...JSON.parse(avatar), picture: url });
    } catch {
      /* fall through to plain value */
    }
  }
  return url;
}
