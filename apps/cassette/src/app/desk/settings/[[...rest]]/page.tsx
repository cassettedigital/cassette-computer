import { redirect } from "next/navigation";

/**
 * The window's old Settings addresses. Account and Settings are one place since round Account (the founder,
 * 2026-12-06), so each one goes to the matching view of the window's own Account (desk/account, one page,
 * ?view=), and /desk/settings/account and any other address under it to You. Nothing that linked here breaks: the Mac's menu,
 * the old library's forwards and the website's links from an older app.
 */
export default async function DeskSettingsMoved({ params }: { params: Promise<{ rest?: string[] }> }) {
  const { rest } = await params;
  const was = rest?.[0];
  if (was === "appearance") redirect("/desk/account?view=appearance");
  if (was === "purchases") redirect("/desk/account?view=purchases");
  if (was === "hidden") redirect("/desk/account?view=hidden");
  redirect("/desk/account");
}
