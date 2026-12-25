import type { Role } from "./generated/client.js";
const permissions = {
  read: ["OWNER", "ADMIN", "DEVELOPER", "VIEWER"],
  edit: ["OWNER", "ADMIN", "DEVELOPER"],
  delete: ["OWNER", "ADMIN"],
  invite: ["OWNER", "ADMIN"],
  audit: ["OWNER", "ADMIN"],
};
export type Permission = keyof typeof permissions;
export function allowed(role: Role, action: Permission) {
  return permissions[action]?.includes(role) ?? false;
}
