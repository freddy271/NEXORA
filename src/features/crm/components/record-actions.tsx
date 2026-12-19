"use client";

import { MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

import { ConfirmDelete } from "../../shared/components/confirm-delete";
import { fullName } from "../../shared/format";
import type { Company, Contact, Lookups } from "../../shared/types";
import { deleteCompany, deleteContact } from "../actions";
import { CompanyFormDialog } from "./company-form-dialog";
import { ContactFormDialog } from "./contact-form-dialog";

function ActionsShell({
  label,
  onEdit,
  onDelete,
}: {
  label: string;
  onEdit: () => void;
  onDelete: () => void;
}) {
  return (
    <>
      <Button variant="outline" onClick={onEdit}>
        <Pencil /> Edit
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" size="icon" aria-label={`More ${label} actions`}>
            <MoreHorizontal />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={onEdit}>
            <Pencil /> Edit {label}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onSelect={onDelete}>
            <Trash2 /> Delete {label}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  );
}

export function ContactActions({ contact, lookups }: { contact: Contact; lookups: Lookups }) {
  const router = useRouter();
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  return (
    <>
      <ActionsShell label="contact" onEdit={() => setEditOpen(true)} onDelete={() => setDeleteOpen(true)} />
      <ContactFormDialog open={editOpen} onOpenChange={setEditOpen} contact={contact} lookups={lookups} />
      <ConfirmDelete
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title="Delete contact?"
        description={
          <>
            <span className="font-medium text-foreground">{fullName(contact.first_name, contact.last_name)}</span> will be
            permanently deleted. Their tasks, deals and history are kept and unlinked.
          </>
        }
        onConfirm={async () => {
          const result = await deleteContact(contact.id);
          if (!result.ok) {
            toast.error(result.error);
            return false;
          }
          toast.success("Contact deleted");
          router.push("/crm?tab=contacts");
        }}
      />
    </>
  );
}

export function CompanyActions({ company, lookups }: { company: Company; lookups: Lookups }) {
  const router = useRouter();
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  return (
    <>
      <ActionsShell label="company" onEdit={() => setEditOpen(true)} onDelete={() => setDeleteOpen(true)} />
      <CompanyFormDialog open={editOpen} onOpenChange={setEditOpen} company={company} lookups={lookups} />
      <ConfirmDelete
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title="Delete company?"
        description={
          <>
            <span className="font-medium text-foreground">{company.name}</span> will be permanently deleted. Contacts,
            deals, projects and tasks linked to it are kept and unlinked.
          </>
        }
        onConfirm={async () => {
          const result = await deleteCompany(company.id);
          if (!result.ok) {
            toast.error(result.error);
            return false;
          }
          toast.success("Company deleted");
          router.push("/crm?tab=companies");
        }}
      />
    </>
  );
}
