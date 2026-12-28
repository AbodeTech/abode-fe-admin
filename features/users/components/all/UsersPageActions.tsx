"use client";

import { useHasPermission } from "@/hooks/use-admin-permission";
import { RegisterUserModal } from "../modals/RegisterUserModal";
import { UsersExportModal } from "./UsersExportModal";

export function UsersPageActions() {
  const canRegister = useHasPermission("create_user");
  return (
    <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center sm:justify-end">
      {canRegister && <RegisterUserModal />}
      <UsersExportModal />
    </div>
  );
}
