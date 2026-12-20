"use server";

import prisma from "@/lib/prisma";
import { requireAuth } from "@/lib/auth-utils";
import { UserRole } from "@/generated/prisma";
import { revalidatePath } from "next/cache";

export async function deleteServiceAction(id: string) {
  await requireAuth([UserRole.ADMIN, UserRole.SUPER_ADMIN]);

  const service = await prisma.service.findUnique({
    where: { id },
    select: {
      id: true,
      requests: { select: { id: true, marketplaceJobId: true } },
    },
  });
  if (!service) return { success: false, message: "Service not found." };

  if (service.requests.some((r) => r.marketplaceJobId)) {
    return {
      success: false,
      message:
        "This service has paid/accepted jobs linked to it and cannot be deleted.",
    };
  }

  try {
    const requestIds = service.requests.map((r) => r.id);
    if (requestIds.length > 0) {
      await prisma.message.deleteMany({ where: { serviceRequestId: { in: requestIds } } });
      await prisma.serviceRequest.deleteMany({ where: { serviceId: id } });
    }
    await prisma.service.delete({ where: { id } });
  } catch (error) {
    console.error("[DELETE_SERVICE]", error);
    return { success: false, message: "Failed to delete service. Please try again." };
  }

  revalidatePath("/admin/services");
  revalidatePath("/services");
  revalidatePath("/construction/services");
  return { success: true, message: "Service deleted." };
}
