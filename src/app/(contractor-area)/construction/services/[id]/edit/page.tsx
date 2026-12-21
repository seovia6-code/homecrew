import { auth } from "@/auth";
import prisma from "@/lib/prisma";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { notFound, redirect } from "next/navigation";
import { EditServiceForm } from "@/components/contractor/edit-service-form";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Edit Service — HomeCreww" };

export default async function EditServicePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await auth();
  if (!session?.user?.id) redirect("/login");

  const service = await prisma.service.findFirst({
    where: { id, contractorId: session.user.id },
    select: {
      id: true,
      title: true,
      description: true,
      category: true,
      priceFrom: true,
      priceTo: true,
      priceUnit: true,
    },
  });
  if (!service) notFound();

  return (
    <div className="p-4 lg:p-6 max-w-3xl space-y-6">
      <div className="flex items-center gap-3">
        <Link
          href="/construction/services"
          className="w-9 h-9 flex items-center justify-center rounded-xl border border-gray-200 hover:bg-gray-50 text-gray-500 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
        </Link>
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Edit Service</h1>
          <p className="text-gray-500 text-sm">Changes show to customers straight away</p>
        </div>
      </div>

      <EditServiceForm service={service} />
    </div>
  );
}
