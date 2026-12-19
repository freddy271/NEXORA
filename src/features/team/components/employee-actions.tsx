"use client";

import { CalendarPlus, Pencil, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";

import { ConfirmDelete } from "../../shared/components/confirm-delete";
import { fullName } from "../../shared/format";
import type { Member } from "../../shared/types";
import { deleteEmployee } from "../actions";
import type { Department, Employee } from "../types";
import { EmployeeFormDialog } from "./employee-form-dialog";
import { TimeOffDialog } from "./time-off-dialog";

export function EmployeeActions({
  employee,
  employees,
  departments,
  members,
  isAdmin,
  canRequest,
}: {
  employee: Employee;
  employees: Employee[];
  departments: Department[];
  members: Member[];
  isAdmin: boolean;
  canRequest: boolean;
}) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [timeOff, setTimeOff] = useState(false);
  const [deleting, setDeleting] = useState(false);

  return (
    <>
      {canRequest && employee.status !== "former" ? (
        <Button variant="outline" onClick={() => setTimeOff(true)}>
          <CalendarPlus /> {isAdmin ? "Add time off" : "Request time off"}
        </Button>
      ) : null}
      {isAdmin ? (
        <>
          <Button variant="outline" onClick={() => setEditing(true)}>
            <Pencil /> Edit
          </Button>
          <Button variant="ghost" size="icon" aria-label="Delete employee" className="text-muted-foreground" onClick={() => setDeleting(true)}>
            <Trash2 />
          </Button>
        </>
      ) : null}
      <EmployeeFormDialog
        open={editing}
        onOpenChange={setEditing}
        employee={employee}
        employees={employees}
        departments={departments}
        members={members}
      />
      <TimeOffDialog open={timeOff} onOpenChange={setTimeOff} employees={[employee]} defaultEmployeeId={employee.id} isAdmin={isAdmin} />
      <ConfirmDelete
        open={deleting}
        onOpenChange={setDeleting}
        title="Delete employee?"
        description={
          <>
            <span className="font-medium text-foreground">{fullName(employee.first_name, employee.last_name)}</span> and their time
            off history will be permanently deleted. To keep the record, set their status to Former instead.
          </>
        }
        onConfirm={async () => {
          const result = await deleteEmployee(employee.id);
          if (!result.ok) {
            toast.error(result.error);
            return false;
          }
          toast.success("Employee deleted");
          router.push("/team");
        }}
      />
    </>
  );
}
