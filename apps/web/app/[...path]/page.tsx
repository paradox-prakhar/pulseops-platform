import { notFound } from "next/navigation";
import { Diagnostics, Docs } from "../public";
import { Account } from "../account";
import { Workspace } from "../workspace";
export default async function Route({
  params,
}: {
  params: Promise<{ path: string[] }>;
}) {
  const { path } = await params;
  const page = path.join("/");
  if (page === "docs") return <Docs />;
  if (page === "demo" || page === "status")
    return <Diagnostics demo={page === "demo"} />;
  if (
    [
      "login",
      "register",
      "resend-verification",
      "verify-email",
      "forgot-password",
      "reset-password",
      "invite",
    ].includes(page)
  )
    return <Account page={page} />;
  if (
    [
      "onboarding",
      "dashboard",
      "projects",
      "projects/new",
      "audit",
      "team",
      "settings",
    ].includes(page) ||
    /^projects\/[0-9a-f-]{36}$/.test(page)
  )
    return <Workspace page={page} />;
  notFound();
}
