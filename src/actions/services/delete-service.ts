"use server";

import prisma from "@/lib/prisma";
import { requireAuth, isAdmin } from "@/lib/auth-utils";
import { UserRole } from "@/generated/prisma";
import { revalidatePath } from "next/cache";

/** Admins can delete any service; traders only their own. */
export async function deleteServiceAction(id: string) {
  const session = await requireAuth([UserRole.CONTRACTOR]);
  const admin = isAdmin(session.user.role as UserRole);

  const service = await prisma.service.findUnique({
    where: { id },
    select: {
      id: true,
      contractorId: true,
      requests: { select: { id: true, marketplaceJobId: true } },
    },
  });
  if (!service || (!admin && service.contractorId !== session.user.id)) {
    return { success: false, message: "Service not found." };
  }

  if (service.requests.some((r) => r.marketplaceJobId)) {
    return {
      success: false,
      message: "This service has paid/accepted jobs linked to it and cannot be deleted.",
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
