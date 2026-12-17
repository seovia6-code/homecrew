import type { Metadata } from "next";
import { getTeamAction } from "@/actions/team";
import { TeamClient } from "./team-client";

export const metadata: Metadata = { title: "My Team — HomeCreww Trader" };

export default async function TeamPage() {
  const { members, roles } = await getTeamAction();
  return <TeamClient initialTeam={members} initialRoles={roles} />;
}
