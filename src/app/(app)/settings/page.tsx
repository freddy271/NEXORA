import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";

import { AppearanceForm } from "./appearance-form";
import { ProfileForm } from "./profile-form";
import { WorkspaceForm } from "./workspace-form";
import { PageContainer, PageHeader } from "@/components/page-header";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PLANS } from "@/lib/billing/plans";
import { getCurrentBilling } from "@/lib/billing/server";
import { PageSkeleton } from "@/components/shell/app-shell-skeleton";
import { initials } from "@/lib/initials";
import { createClient } from "@/lib/supabase/server";
import { canManageWorkspace, ROLE_LABELS, type WorkspaceRole } from "@/lib/workspace/roles";
import { getCurrentWorkspace } from "@/lib/workspace/server";

export const metadata: Metadata = { title: "Settings" };

async function getMembers(workspaceId: string) {
  const supabase = await createClient();
  const { data: members, error } = await supabase
    .from("workspace_members")
    .select("user_id, role, created_at")
    .eq("workspace_id", workspaceId)
    .order("created_at", { ascending: true });
  if (error) throw new Error(`Could not load members: ${error.message}`);

  const ids = (members ?? []).map((m) => m.user_id);
  const { data: profiles } = ids.length
    ? await supabase.from("profiles").select("id, full_name, avatar_url").in("id", ids)
    : { data: [] };
  const byId = new Map((profiles ?? []).map((p) => [p.id, p]));

  return (members ?? []).map((m) => ({
    userId: m.user_id,
    role: m.role as WorkspaceRole,
    fullName: byId.get(m.user_id)?.full_name ?? null,
    avatarUrl: byId.get(m.user_id)?.avatar_url ?? null,
  }));
}

export default function SettingsPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Settings />
    </Suspense>
  );
}

async function Settings() {
  const { workspace, role, user } = await getCurrentWorkspace();
  const [members, billing] = await Promise.all([getMembers(workspace.id), getCurrentBilling()]);
  const plan = billing.plan;
  const canManage = canManageWorkspace(role);

  return (
    <PageContainer className="max-w-3xl">
      <PageHeader title="Settings" description="Manage your profile, workspace and preferences." />

      <Card id="profile">
        <CardHeader>
          <CardTitle className="text-base">Profile</CardTitle>
          <CardDescription>How you appear to teammates.</CardDescription>
        </CardHeader>
        <CardContent>
          <ProfileForm fullName={user.fullName ?? ""} email={user.email} />
        </CardContent>
      </Card>

      <Card id="workspace">
        <CardHeader>
          <CardTitle className="text-base">Workspace</CardTitle>
          <CardDescription>
            {canManage ? "Rename your workspace." : "Only owners and admins can change workspace settings."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <WorkspaceForm name={workspace.name} slug={workspace.slug} canManage={canManage} />
        </CardContent>
      </Card>

      <Card id="billing">
        <CardHeader>
          <CardTitle className="text-base">Plan &amp; billing</CardTitle>
          <CardDescription>
            {workspace.name} is on the {PLANS[plan].name} plan.
          </CardDescription>
          <CardAction>
            <Button variant="outline" size="sm" asChild>
              <Link href="/settings/billing">{canManage ? "Manage plan" : "View plan"}</Link>
            </Button>
          </CardAction>
        </CardHeader>
      </Card>

      <Card id="members">
        <CardHeader>
          <CardTitle className="text-base">Members</CardTitle>
          <CardDescription>
            {members.length} {members.length === 1 ? "person has" : "people have"} access to this workspace. Invitations
            arrive with the Team module.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ul className="divide-y rounded-lg border">
            {members.map((m) => (
              <li key={m.userId} className="flex items-center gap-3 px-3 py-2.5">
                <Avatar className="size-8">
                  {m.avatarUrl ? <AvatarImage src={m.avatarUrl} alt="" /> : null}
                  <AvatarFallback className="text-xs">{initials(m.fullName, m.userId === user.id ? user.email : "?")}</AvatarFallback>
                </Avatar>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">
                    {m.fullName ?? "Unnamed member"}
                    {m.userId === user.id ? <span className="ml-1.5 text-xs font-normal text-muted-foreground">(you)</span> : null}
                  </p>
                  {m.userId === user.id ? <p className="truncate text-xs text-muted-foreground">{user.email}</p> : null}
                </div>
                <Badge variant={m.role === "owner" ? "default" : "secondary"} className="font-normal">
                  {ROLE_LABELS[m.role]}
                </Badge>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>

      <Card id="appearance">
        <CardHeader>
          <CardTitle className="text-base">Appearance</CardTitle>
          <CardDescription>Choose a theme. System follows your device settings.</CardDescription>
        </CardHeader>
        <CardContent>
          <AppearanceForm />
        </CardContent>
      </Card>
    </PageContainer>
  );
}
