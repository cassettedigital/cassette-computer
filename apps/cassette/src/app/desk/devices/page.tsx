import { notFound } from "next/navigation";
import { Devices } from "../Shelves";
import { deskUser } from "../session";
import { deskDevicesFirst } from "../source";

export const metadata = { title: "Devices" };

/** Your devices from this Mac's copy at once, the cloud's answer taking its place when it comes (source.ts keptFirst);
    with no copy yet, the cloud's answer behind the loading screen. */
export default async function DeskDevices() {
  const user = await deskUser();
  const { kept, fresh } = await deskDevicesFirst(user.id);
  if (kept) return <Devices devices={kept} fresh={fresh} />;
  const devices = await fresh;
  if (!devices) notFound();
  return <Devices devices={devices} />;
}
