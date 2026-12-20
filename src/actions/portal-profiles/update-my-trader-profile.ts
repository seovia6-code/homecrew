"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import prisma from "@/lib/prisma";
import { requireAuth } from "@/lib/auth-utils";
import { UserRole } from "@/generated/prisma";
import { ukPostcodeSchema } from "@/lib/uk-postcode";

const Schema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(80),
  companyName: z.string().trim().min(2, "Company / trade name is required").max(100),
  phone: z
    .string()
    .trim()
    .max(20)
    .regex(/^[+\d\s()-]*$/, "Enter a valid phone number")
    .optional(),
  postcode: ukPostcodeSchema,
});

export async function updateMyTraderProfileAction(formData: unknown) {
  const session = await requireAuth([UserRole.CONTRACTOR]);

  const parsed = Schema.safeParse(formData);
  if (!parsed.success) {
    return {
      success: false as const,
      message: parsed.error.issues[0]?.message ?? "Invalid input",
    };
  }

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { avatar: true },
  });
  if (!user) return { success: false as const, message: "Account not found." };

  let avatarPayload: Record<string, unknown> = { companyName: parsed.data.companyName };
  try {
    if (user.avatar?.startsWith("{")) {
      avatarPayload = { ...JSON.parse(user.avatar), ...avatarPayload };
    }
  } catch {
    /* ignore bad JSON */
  }

  try {
    await prisma.user.update({
      where: { id: session.user.id },
      data: {
        name: `${parsed.data.name} — ${parsed.data.companyName}`,
        phone: parsed.data.phone || null,
        postcode: parsed.data.postcode,
        avatar: JSON.stringify(avatarPayload),
      },
    });
  } catch (err) {
    console.error("[UPDATE_MY_TRADER_PROFILE]", err);
    return { success: false as const, message: "Could not update profile. Please try again." };
  }

  revalidatePath("/construction", "layout");
  return { success: true as const, message: "Profile updated." };
}
