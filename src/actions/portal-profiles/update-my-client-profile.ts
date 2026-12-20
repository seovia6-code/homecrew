"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import prisma from "@/lib/prisma";
import { requireAuth } from "@/lib/auth-utils";
import { UserRole } from "@/generated/prisma";

const Schema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(80),
  phone: z
    .string()
    .trim()
    .max(20)
    .regex(/^[+\d\s()-]*$/, "Enter a valid phone number")
    .optional(),
});

export async function updateMyClientProfileAction(formData: unknown) {
  const session = await requireAuth([UserRole.CLIENT]);

  const parsed = Schema.safeParse(formData);
  if (!parsed.success) {
    return {
      success: false as const,
      message: parsed.error.issues[0]?.message ?? "Invalid input",
    };
  }

  try {
    await prisma.user.update({
      where: { id: session.user.id },
      data: {
        name: parsed.data.name,
        phone: parsed.data.phone || null,
      },
    });
  } catch (err) {
    console.error("[UPDATE_MY_CLIENT_PROFILE]", err);
    return { success: false as const, message: "Could not update profile. Please try again." };
  }

  revalidatePath("/customer", "layout");
  return { success: true as const, message: "Profile updated." };
}
