"use server";

import { z } from "zod";
import prisma from "@/lib/prisma";
import { requireAuth } from "@/lib/auth-utils";
import { UserRole } from "@/generated/prisma";
import { revalidatePath } from "next/cache";
import { notifyUserWithEmail } from "@/lib/marketplace-notify";
import { notifyClientServiceRequestSent } from "@/lib/service-request-emails";
import { createDirectJobForServiceRequest } from "@/lib/direct-request-job";
import { formatMoney } from "@/lib/money";
import { getAppUrl } from "@/lib/app-url";
import {
  contactDetailsBlockedMessage,
  containsContactDetails,
} from "@/lib/chat-contact-guard";

const RequestServiceSchema = z.object({
  serviceId: z.string().min(1),
  message: z.string().optional(),
  location: z.string().optional(),
  budget: z.preprocess(
    (v) => (v === "" || v === null || v === undefined ? undefined : Number(v)),
    z
      .number({ message: "Enter a valid budget in £." })
      .min(1, "Enter your budget in £ (minimum £1).")
      .optional()
  ),
});

export async function requestServiceAction(formData: unknown) {
  const session = await requireAuth([UserRole.CLIENT]);

  const parsed = RequestServiceSchema.safeParse(formData);
  if (!parsed.success) {
    return { success: false, message: parsed.error.issues[0]?.message ?? "Invalid input" };
  }

  if (
    parsed.data.message?.trim() &&
    containsContactDetails(parsed.data.message)
  ) {
    return { success: false, message: contactDetailsBlockedMessage() };
  }

  try {
    const openStatuses = ["PENDING", "ACCEPTED", "IN_PROGRESS"] as const;
    const existing = await prisma.serviceRequest.findFirst({
      where: {
        serviceId: parsed.data.serviceId,
        clientId: session.user.id,
        status: { in: [...openStatuses] },
      },
    });
    if (existing) {
      return { success: false, message: "You have already requested this service." };
    }

    const service = await prisma.service.findUnique({
      where: { id: parsed.data.serviceId },
      include: {
        contractor: { select: { id: true, name: true, email: true } },
      },
    });

    if (!service || !service.isActive) {
      return { success: false, message: "Service not found or inactive." };
    }

    const created = await prisma.serviceRequest.create({
      data: {
        serviceId: parsed.data.serviceId,
        clientId: session.user.id,
        message: parsed.data.message,
        location: parsed.data.location,
        budget: parsed.data.budget,
      },
    });

    await createDirectJobForServiceRequest({
      serviceRequestId: created.id,
      clientId: session.user.id,
      traderId: service.contractor.id,
      title: service.title,
      category: service.category,
      description: parsed.data.message,
      location: parsed.data.location || null,
      budget: parsed.data.budget,
    });

    const clientName = session.user.name ?? "Client";
    void notifyUserWithEmail({
      userId: service.contractor.id,
      title: "New job invitation",
      message: `${clientName} requested a quote for “${service.title}”.`,
      type: "INFO",
      link: "/construction/invitations",
      emailKey: "service_request_created",
      emailVars: {
        contractorName: service.contractor.name.split(" — ")[0] ?? service.contractor.name,
        clientName,
        serviceTitle: service.title,
        category: service.category ?? "—",
        location: parsed.data.location || "—",
        budget:
          parsed.data.budget != null ? formatMoney(parsed.data.budget) : "—",
        message: parsed.data.message || "—",
        requestsUrl: `${getAppUrl()}/construction/invitations`,
      },
    });

    await notifyClientServiceRequestSent({
      clientId: session.user.id!,
      serviceTitle: service.title,
      traderName: service.contractor.name,
      category: service.category,
      location: parsed.data.location,
      budget: parsed.data.budget,
      message: parsed.data.message,
    });

    revalidatePath("/customer/services");
    return { success: true, message: "Request sent to trader!" };
  } catch (error) {
    console.error("[REQUEST_SERVICE]", error);
    return { success: false, message: "Something went wrong. Please try again." };
  }
}
