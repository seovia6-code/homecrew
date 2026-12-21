"use server";

import { z } from "zod";
import prisma from "@/lib/prisma";
import { requireAuth } from "@/lib/auth-utils";
import { UserRole } from "@/generated/prisma";
import { revalidatePath } from "next/cache";

const CreateServiceSchema = z.object({
  title: z.string().trim().optional().default(""),
  description: z.string().trim().min(10, "Description must be at least 10 characters"),
  category: z.string().trim().optional(),
  categories: z.array(z.string().trim().min(1)).optional(),
  priceFrom: z.coerce.number().min(0).optional(),
  priceTo: z.coerce.number().min(0).optional(),
  priceUnit: z.string().optional(),
});

export async function createServiceAction(formData: unknown) {
  const session = await requireAuth([UserRole.CONTRACTOR]);

  const trader = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { postcode: true },
  });
  if (!trader?.postcode?.trim()) {
    return {
      success: false,
      message: "Add your UK postcode on your profile before listing a service.",
    };
  }

  const parsed = CreateServiceSchema.safeParse(formData);
  if (!parsed.success) {
    return { success: false, message: parsed.error.issues[0]?.message ?? "Invalid input" };
  }

  const rawCategories = [
    ...(parsed.data.categories ?? []),
    ...(parsed.data.category ? [parsed.data.category] : []),
  ];
  const categories = [...new Set(rawCategories.map((c) => c.trim()).filter(Boolean))];

  if (categories.length === 0) {
    return { success: false, message: "Please select at least one service category." };
  }

  const baseTitle = parsed.data.title.trim();
  if (categories.length === 1 && baseTitle.length < 3) {
    return { success: false, message: "Title must be at least 3 characters." };
  }

  try {
    const records = categories.map((category) => ({
      title:
        categories.length === 1
          ? baseTitle
          : baseTitle
            ? `${category} — ${baseTitle}`
            : category,
      description: parsed.data.description,
      category,
      priceFrom: parsed.data.priceFrom,
      priceTo: parsed.data.priceTo,
      priceUnit: parsed.data.priceUnit || undefined,
      contractorId: session.user.id,
    }));

    await prisma.service.createMany({ data: records });

    revalidatePath("/construction/services");
    revalidatePath("/services");
    return {
      success: true,
      count: records.length,
      message:
        records.length === 1
          ? "Service added successfully!"
          : `${records.length} services added successfully!`,
    };
  } catch (error) {
    console.error("[CREATE_SERVICE]", error);
    return { success: false, message: "Something went wrong. Please try again." };
  }
}

const UpdateServiceSchema = z.object({
  title: z.string().trim().min(3, "Title must be at least 3 characters"),
  description: z.string().trim().min(10, "Description must be at least 10 characters"),
  category: z.string().trim().min(1, "Please select a service category."),
  priceFrom: z.coerce.number().min(0).optional(),
  priceTo: z.coerce.number().min(0).optional(),
  priceUnit: z.string().optional(),
});

export async function updateServiceAction(id: string, formData: unknown) {
  const session = await requireAuth([UserRole.CONTRACTOR]);

  const parsed = UpdateServiceSchema.safeParse(formData);
  if (!parsed.success) {
    return { success: false, message: parsed.error.issues[0]?.message ?? "Invalid input" };
  }
  const { priceFrom, priceTo } = parsed.data;
  if (priceFrom != null && priceTo != null && priceTo < priceFrom) {
    return { success: false, message: "Max price cannot be less than min price." };
  }

  try {
    const res = await prisma.service.updateMany({
      where: { id, contractorId: session.user.id },
      data: {
        title: parsed.data.title,
        description: parsed.data.description,
        category: parsed.data.category,
        priceFrom: priceFrom ?? null,
        priceTo: priceTo ?? null,
        priceUnit: parsed.data.priceUnit || null,
      },
    });
    if (res.count === 0) return { success: false, message: "Service not found." };
  } catch (error) {
    console.error("[UPDATE_SERVICE]", error);
    return { success: false, message: "Something went wrong. Please try again." };
  }

  revalidatePath("/construction/services");
  revalidatePath("/services");
  revalidatePath("/admin/services");
  return { success: true, message: "Service updated." };
}

export async function toggleServiceAction(id: string, isActive: boolean) {
  const session = await requireAuth([UserRole.CONTRACTOR]);

  await prisma.service.updateMany({
    where: { id, contractorId: session.user.id },
    data: { isActive },
  });
  revalidatePath("/construction/services");
  revalidatePath("/services");
}
