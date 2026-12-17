"use server";

import { z } from "zod";
import prisma from "@/lib/prisma";
import { requireAuth } from "@/lib/auth-utils";
import { UserRole } from "@/generated/prisma";
import { revalidatePath } from "next/cache";
import { DEFAULT_TEAM_ROLES } from "@/lib/team-roles";

// Every query is scoped by the signed-in trader's id — never trust an id from the client alone.

const memberSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(100),
  role: z.string().trim().min(1, "Role is required").max(60),
  phone: z.string().trim().max(30),
  email: z.union([z.literal(""), z.email("Enter a valid email").max(200)]),
});

const roleSchema = z.string().trim().min(1, "Role is required").max(60);

export type TeamMemberInput = z.input<typeof memberSchema>;

const memberSelect = {
  id: true,
  name: true,
  role: true,
  phone: true,
  email: true,
  status: true,
} as const;

function fail(message: string) {
  return { success: false as const, message };
}

async function requireTraderId() {
  const session = await requireAuth([UserRole.CONTRACTOR]);
  return session.user.id!;
}

async function getRoles(traderId: string) {
  const user = await prisma.user.findUnique({
    where: { id: traderId },
    select: { teamRoles: true },
  });
  return user?.teamRoles.length ? user.teamRoles : DEFAULT_TEAM_ROLES;
}

async function saveRoles(traderId: string, roles: string[]) {
  await prisma.user.update({ where: { id: traderId }, data: { teamRoles: roles } });
  revalidatePath("/construction/team");
}

export async function getTeamAction() {
  const traderId = await requireTraderId();
  const [members, roles] = await Promise.all([
    prisma.traderTeamMember.findMany({
      where: { traderId },
      orderBy: { createdAt: "asc" },
      select: memberSelect,
    }),
    getRoles(traderId),
  ]);
  return { members, roles };
}

export async function saveTeamMemberAction(input: TeamMemberInput, id?: string) {
  const traderId = await requireTraderId();
  const parsed = memberSchema.safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0].message);

  if (!(await getRoles(traderId)).includes(parsed.data.role)) {
    return fail("That role no longer exists. Pick another one.");
  }

  if (id) {
    const { count } = await prisma.traderTeamMember.updateMany({
      where: { id, traderId },
      data: parsed.data,
    });
    if (!count) return fail("Team member not found");
  }

  const member = id
    ? await prisma.traderTeamMember.findFirstOrThrow({
        where: { id, traderId },
        select: memberSelect,
      })
    : await prisma.traderTeamMember.create({
        data: { ...parsed.data, traderId },
        select: memberSelect,
      });

  revalidatePath("/construction/team");
  return { success: true as const, member };
}

export async function setTeamMemberStatusAction(id: string, status: "active" | "on_leave") {
  const traderId = await requireTraderId();
  if (status !== "active" && status !== "on_leave") return fail("Invalid status");

  const { count } = await prisma.traderTeamMember.updateMany({
    where: { id, traderId },
    data: { status },
  });
  if (!count) return fail("Team member not found");

  revalidatePath("/construction/team");
  return { success: true as const };
}

export async function deleteTeamMemberAction(id: string) {
  const traderId = await requireTraderId();
  const { count } = await prisma.traderTeamMember.deleteMany({ where: { id, traderId } });
  if (!count) return fail("Team member not found");

  revalidatePath("/construction/team");
  return { success: true as const };
}

export async function addTeamRoleAction(name: string) {
  const traderId = await requireTraderId();
  const parsed = roleSchema.safeParse(name);
  if (!parsed.success) return fail(parsed.error.issues[0].message);

  const roles = await getRoles(traderId);
  if (roles.includes(parsed.data)) return fail("This role already exists");

  const next = [...roles, parsed.data];
  await saveRoles(traderId, next);
  return { success: true as const, roles: next };
}

export async function renameTeamRoleAction(oldName: string, newName: string) {
  const traderId = await requireTraderId();
  const parsed = roleSchema.safeParse(newName);
  if (!parsed.success) return fail(parsed.error.issues[0].message);

  const roles = await getRoles(traderId);
  if (!roles.includes(oldName)) return fail("Role not found");
  if (parsed.data !== oldName && roles.includes(parsed.data)) {
    return fail("This role already exists");
  }

  const next = roles.map((r) => (r === oldName ? parsed.data : r));
  await prisma.traderTeamMember.updateMany({
    where: { traderId, role: oldName },
    data: { role: parsed.data },
  });
  await saveRoles(traderId, next);
  return { success: true as const, roles: next };
}

export async function deleteTeamRoleAction(name: string) {
  const traderId = await requireTraderId();
  const inUse = await prisma.traderTeamMember.count({ where: { traderId, role: name } });
  if (inUse) return fail("Cannot delete — role is in use");

  const roles = await getRoles(traderId);
  const next = roles.filter((r) => r !== name);
  if (!next.length) return fail("Keep at least one role");

  await saveRoles(traderId, next);
  return { success: true as const, roles: next };
}
