"use client";

import { MoreHorizontal, Pencil, Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

import { ConfirmDelete } from "../../shared/components/confirm-delete";
import { RelativeTime } from "../../shared/components/relative-time";
import { useAction } from "../../shared/components/use-action";
import { deleteConversation, renameConversation } from "../actions";
import type { ConversationSummary } from "../queries";

export function ConversationList({
  conversations,
  activeId,
  onNavigate,
}: {
  conversations: ConversationSummary[];
  activeId: string | null;
  onNavigate?: () => void;
}) {
  const router = useRouter();
  const [renaming, setRenaming] = useState<ConversationSummary | null>(null);
  const [deleting, setDeleting] = useState<ConversationSummary | null>(null);
  const [title, setTitle] = useState("");
  const rename = useAction(renameConversation, { success: "Conversation renamed" });
  const remove = useAction(deleteConversation, { success: "Conversation deleted" });

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="p-3">
        <Button asChild variant="outline" className="w-full justify-start">
          <Link href="/assistant" onClick={onNavigate}>
            <Plus /> New conversation
          </Link>
        </Button>
      </div>
      <nav aria-label="Conversations" className="min-h-0 flex-1 overflow-y-auto px-2 pb-3">
        {conversations.length === 0 ? (
          <p className="px-2 py-6 text-center text-xs text-muted-foreground">
            Your conversations will appear here. Only you can see them.
          </p>
        ) : (
          <ul className="space-y-0.5">
            {conversations.map((c) => {
              const active = c.id === activeId;
              return (
                <li key={c.id} className="group/item relative">
                  <Link
                    href={`/assistant?c=${c.id}`}
                    onClick={onNavigate}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex flex-col gap-0.5 rounded-md px-2.5 py-2 pr-8 text-sm transition-colors hover:bg-muted",
                      active && "bg-muted font-medium",
                    )}
                  >
                    <span className="truncate">{c.title}</span>
                    <span className="text-xs font-normal text-muted-foreground">
                      <RelativeTime value={c.updated_at} />
                    </span>
                  </Link>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon-xs"
                        aria-label={`Options for ${c.title}`}
                        className="absolute top-2 right-1.5 opacity-0 group-hover/item:opacity-100 focus-visible:opacity-100 aria-expanded:opacity-100"
                      >
                        <MoreHorizontal />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-40">
                      <DropdownMenuItem
                        onSelect={() => {
                          setTitle(c.title);
                          setRenaming(c);
                        }}
                      >
                        <Pencil /> Rename
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem variant="destructive" onSelect={() => setDeleting(c)}>
                        <Trash2 /> Delete
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </li>
              );
            })}
          </ul>
        )}
      </nav>

      <Dialog open={Boolean(renaming)} onOpenChange={(o) => !o && !rename.pending && setRenaming(null)}>
        <DialogContent className="sm:max-w-md">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!renaming) return;
              const done = await rename.run(renaming.id, title);
              if (done !== undefined) {
                setRenaming(null);
                router.refresh();
              }
            }}
            className="space-y-4"
          >
            <DialogHeader>
              <DialogTitle>Rename conversation</DialogTitle>
              <DialogDescription>Give this conversation a name you&rsquo;ll recognize later.</DialogDescription>
            </DialogHeader>
            <Input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} autoFocus aria-label="Title" />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setRenaming(null)} disabled={rename.pending}>
                Cancel
              </Button>
              <Button type="submit" disabled={rename.pending || !title.trim()}>
                {rename.pending ? "Saving…" : "Save"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDelete
        open={Boolean(deleting)}
        onOpenChange={(o) => !o && setDeleting(null)}
        title="Delete conversation?"
        description={
          <>
            “{deleting?.title}” and all of its messages will be deleted. Records the assistant created stay in your
            workspace.
          </>
        }
        onConfirm={async () => {
          if (!deleting) return false;
          const done = await remove.run(deleting.id);
          if (done === undefined) return false;
          if (deleting.id === activeId) router.push("/assistant");
          else router.refresh();
        }}
      />
    </div>
  );
}

