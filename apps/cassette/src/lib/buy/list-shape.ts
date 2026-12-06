import type { BuyOption } from "@/app/(taste)/album/[slug]/types";

/**
 * A record's Buy list, as the one Buy button takes it. lib/buy/lists.ts makes these (it reads the database);
 * the shape lives here, apart from those reads, so a file that only carries a list (lib/saved/shape.ts) doesn't
 * reach the database, and the computer app's public copy can hold it.
 */
export type BuyList = { options: BuyOption[]; pick: string | null; apple: boolean };
