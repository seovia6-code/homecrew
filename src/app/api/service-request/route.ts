import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import prisma from "@/lib/prisma";
import { getAppUrl } from "@/lib/app-url";
import { notifyUserWithEmail } from "@/lib/marketplace-notify";
import { notifyClientServiceRequestSent } from "@/lib/service-request-emails";
import { createDirectJobForServiceRequest } from "@/lib/direct-request-job";
import { formatMoney } from "@/lib/money";
import {
  contactDetailsBlockedMessage,
  containsContactDetails,
} from "@/lib/chat-contact-guard";

export async function POST(req: NextRequest) {
  const session = await auth();

  if (!session?.user?.id) {
    return NextResponse.json({ success: false, requiresLogin: true }, { status: 401 });
  }

  const role = (session.user as { role?: string }).role;
  if (role !== "CLIENT") {
    return NextResponse.json(
      { success: false, message: "Only customers can request services." },
      { status: 403 }
    );
  }

  try {
    const body = await req.json();
    const { serviceId, message, location, budget } = body;

    if (!serviceId) {
      return NextResponse.json({ success: false, message: "Service ID is required." }, { status: 400 });
    }

    const firstBody = typeof message === "string" ? message.trim() : "";
    if (firstBody && containsContactDetails(firstBody)) {
      return NextResponse.json(
        { success: false, message: contactDetailsBlockedMessage() },
        { status: 400 }
      );
    }

    const service = await prisma.service.findUnique({
      where: { id: serviceId },
      include: {
        contractor: { select: { id: true, name: true, email: true } },
      },
    });
    if (!service || !service.isActive) {
      return NextResponse.json(
        { success: false, message: "Service not found or inactive." },
        { status: 404 }
      );
    }

    const openStatuses = ["PENDING", "ACCEPTED", "IN_PROGRESS"] as const;
    const existing = await prisma.serviceRequest.findFirst({
      where: {
        serviceId,
        clientId: session.user.id,
        status: { in: [...openStatuses] },
      },
    });
    if (existing) {
      // Resume conversation instead of blocking
      return NextResponse.json({
        success: true,
        requestId: existing.id,
        resumed: true,
        message: "Opening your conversation with this trader.",
      });
    }

    const created = await prisma.serviceRequest.create({
      data: {
        serviceId,
        clientId: session.user.id,
        message: message ?? null,
        location: location ?? null,
        budget: budget ? Number(budget) : null,
        status: "PENDING",
      },
    });

    await createDirectJobForServiceRequest({
      serviceRequestId: created.id,
      clientId: session.user.id,
      traderId: service.contractor.id,
      title: service.title,
      category: service.category,
      description: message ?? null,
      location: location || null,
      budget: budget ? Number(budget) : null,
    });

    // Seed first chat message so customer can continue the thread immediately
    if (firstBody) {
      await prisma.message.create({
        data: {
          body: firstBody.slice(0, 2000),
          serviceRequestId: created.id,
          senderId: session.user.id,
        },
      });
    }

    const clientName = session.user.name ?? "Client";
    void notifyUserWithEmail({
      userId: service.contractor.id,
      title: "New message from a customer",
      message: `${clientName} contacted you about “${service.title}”.`,
      type: "INFO",
      link: `/construction/messages/${created.id}`,
      emailKey: "service_request_created",
      emailVars: {
        contractorName: service.contractor.name.split(" — ")[0] ?? service.contractor.name,
        clientName,
        serviceTitle: service.title,
        category: service.category ?? "—",
        location: location || "—",
        budget: budget ? formatMoney(Number(budget)) : "—",
        message: message || "—",
        requestsUrl: `${getAppUrl()}/construction/requests`,
        messagesUrl: `${getAppUrl()}/construction/messages/${created.id}`,
      },
    });

    await notifyClientServiceRequestSent({
      clientId: session.user.id,
      serviceTitle: service.title,
      traderName: service.contractor.name,
      category: service.category,
      location,
      budget,
      message,
    });

    return NextResponse.json({
      success: true,
      requestId: created.id,
      message: "Message sent! Opening chat…",
    });
  } catch (err) {
    console.error("[SERVICE_REQUEST]", err);
    return NextResponse.json({ success: false, message: "Something went wrong." }, { status: 500 });
  }
}
