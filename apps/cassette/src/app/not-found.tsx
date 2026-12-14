import type { Metadata } from "next";
import { connection } from "next/server";
import { SIDECAR_SAME_ORIGIN } from "@/lib/hub-origin";
import { Lost } from "./_taste/Lost";
import { PageFrame } from "./_taste/PageFrame";
import { LeftTheApp } from "./desk/LeftTheApp";

/** Every address with no page behind it, outside the artist and album pages (which keep their own inside their player frame). BUG-544.
 *  Inside the computer app, a website page the app doesn't carry goes to the browser instead (LeftTheApp).
 *
 *  Inside the computer app it is the same page on every computer, whoever is signed in (board #1559, BUG-1400). The
 *  Mac's full build made it ahead, at build time, with no one signed in, while the Windows and Linux builds, which only
 *  compile, drew it for each request with the person's account: the Mac's window showed it signed out, the Windows
 *  window signed in. So in the app (SIDECAR_SAME_ORIGIN: every desktop build is made with the same-origin hub address,
 *  and Next writes it into the server too, lib/env.ts) it is drawn for each request on every build, as every desk page
 *  is, and the export's bundle-check refuses a server that carries one made ahead. And it leaves out the masthead's
 *  account end: the window keeps the person's account in its own sidebar, and the website's account menu here would
 *  send Account to the browser and has no Sign out the app can answer. The website's own 404 is unchanged: made
 *  ahead, with the account end. */
export const metadata: Metadata = { title: "Page not found" };

export default async function NotFound() {
  if (SIDECAR_SAME_ORIGIN) await connection();
  return (
    <PageFrame account={!SIDECAR_SAME_ORIGIN}>
      <LeftTheApp />
      <Lost />
    </PageFrame>
  );
}
