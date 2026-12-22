"use server";

import { revalidatePath } from "next/cache";
import prisma from "@/lib/prisma";
import { requireAuth } from "@/lib/auth-utils";
import { UserRole } from "@/generated/prisma";
import { uploadProfilePhoto } from "@/lib/upload";
import { setAvatarUrl } from "@/lib/avatar";

function revalidatePortal(role: string) {
  revalidatePath(role === UserRole.CONTRACTOR ? "/construction" : "/customer", "layout");
}

export async function updateMyProfilePhotoAction(formData: FormData) {
  const session = await requireAuth([UserRole.CLIENT, UserRole.CONTRACTOR]);
  const file = formData.get("photo");
  if (!(file instanceof File)) {
    return { success: false as const, message: "Choose a photo first." };
  }

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { avatar: true, role: true },
  });
  if (!user) return { success: false as const, message: "Account not found." };

  const uploaded = await uploadProfilePhoto(file, session.user.id);
  if (!uploaded.success) return { success: false as const, message: uploaded.message };

  try {
    await prisma.user.update({
      where: { id: session.user.id },
      data: { avatar: setAvatarUrl(user.avatar, uploaded.file.url) },
    });
  } catch (err) {
    console.error("[UPDATE_PROFILE_PHOTO]", err);
    return { success: false as const, message: "Could not save photo. Please try again." };
  }

  revalidatePortal(user.role);
  return { success: true as const, url: uploaded.file.url };
}

export async function removeMyProfilePhotoAction() {
  const session = await requireAuth([UserRole.CLIENT, UserRole.CONTRACTOR]);

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { avatar: true, role: true },
  });
  if (!user) return { success: false as const, message: "Account not found." };

  await prisma.user.update({
    where: { id: session.user.id },
    data: { avatar: setAvatarUrl(user.avatar, null) },
  });
  await prisma.profilePhoto.deleteMany({ where: { userId: session.user.id } });

  revalidatePortal(user.role);
  return { success: true as const };
}
