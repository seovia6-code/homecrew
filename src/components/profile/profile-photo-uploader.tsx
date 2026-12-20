"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Camera, Loader2, Trash2 } from "lucide-react";
import {
  removeMyProfilePhotoAction,
  updateMyProfilePhotoAction,
} from "@/actions/portal-profiles/profile-photo";

type Props = {
  photoUrl: string | null;
  initials: string;
};

// Server Actions reject bodies over 1 MB, so photos are shrunk in the browser first.
async function shrinkImage(file: File, maxSide = 512): Promise<File> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/jpeg", 0.85)
  );
  if (!blob) throw new Error("Could not process image");
  return new File([blob], "avatar.jpg", { type: "image/jpeg" });
}

export function ProfilePhotoUploader({ photoUrl, initials }: Props) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [pending, startTransition] = useTransition();
  const [preview, setPreview] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const shown = preview ?? photoUrl;

  function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("Please choose an image file.");
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      setError("Photo must be under 15 MB.");
      return;
    }
    setError(null);
    const localUrl = URL.createObjectURL(file);
    setPreview(localUrl);

    startTransition(async () => {
      let small: File;
      try {
        small = await shrinkImage(file);
      } catch {
        URL.revokeObjectURL(localUrl);
        setPreview(null);
        setError("Could not read this image. Try a JPG or PNG.");
        return;
      }
      const fd = new FormData();
      fd.set("photo", small);
      const res = await updateMyProfilePhotoAction(fd);
      URL.revokeObjectURL(localUrl);
      if (!res.success) {
        setPreview(null);
        setError(res.message);
        return;
      }
      setPreview(res.url);
      router.refresh();
    });
  }

  function onRemove() {
    if (!confirm("Remove your profile photo?")) return;
    setError(null);
    startTransition(async () => {
      const res = await removeMyProfilePhotoAction();
      if (!res.success) {
        setError(res.message);
        return;
      }
      setPreview(null);
      router.refresh();
    });
  }

  return (
    <div className="flex flex-col items-start gap-1.5">
      <div className="group relative h-20 w-20">
        <div className="flex h-20 w-20 items-center justify-center overflow-hidden rounded-2xl bg-white/15 text-2xl font-extrabold ring-2 ring-white/30 backdrop-blur">
          {shown ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={shown} alt="Profile photo" className="h-full w-full object-cover" />
          ) : (
            initials
          )}
        </div>
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={pending}
          aria-label="Change profile photo"
          title="Change profile photo"
          className="absolute -bottom-1.5 -right-1.5 flex h-8 w-8 items-center justify-center rounded-full bg-white text-orange-600 shadow-md ring-2 ring-white transition hover:bg-orange-50 disabled:opacity-70"
        >
          {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4" />}
        </button>
        <input ref={inputRef} type="file" accept="image/*" className="hidden" onChange={onPick} />
      </div>
      {shown && !pending && (
        <button
          type="button"
          onClick={onRemove}
          className="inline-flex items-center gap-1 text-[11px] font-medium text-white/80 hover:text-white hover:underline"
        >
          <Trash2 className="h-3 w-3" /> Remove photo
        </button>
      )}
      {error && (
        <p className="max-w-[12rem] rounded-md bg-red-500/90 px-2 py-1 text-[11px] font-medium text-white">
          {error}
        </p>
      )}
    </div>
  );
}
