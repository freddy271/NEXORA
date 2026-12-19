import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";

import { initials } from "../format";
import type { Member } from "../types";

export function memberName(member: Member | undefined | null): string {
  return member?.full_name?.trim() || "Unnamed member";
}

export function MemberAvatar({ member, className }: { member: Member | undefined | null; className?: string }) {
  if (!member) return null;
  return (
    <Avatar className={cn("size-6", className)} title={memberName(member)}>
      {member.avatar_url ? <AvatarImage src={member.avatar_url} alt="" /> : null}
      <AvatarFallback className="text-[10px] font-medium">{initials(memberName(member))}</AvatarFallback>
    </Avatar>
  );
}
