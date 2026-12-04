"use client";

/**
 * Whether store links on this render can pay Cassette, for the parts of the page drawn in the browser.
 * The root layout reads it on the server (storeLinksEarn in physical-stores.ts) and hands the one boolean
 * down here, because the footer is drawn inside client components where the server's settings can't be read
 * (Fryin' Time's paid-links.tsx is the same shape). False until the layout says otherwise.
 */

import { createContext, useContext, type ReactNode } from "react";

const PaidLinksContext = createContext(false);

export function PaidLinksProvider({ value, children }: { value: boolean; children: ReactNode }) {
  return <PaidLinksContext.Provider value={value}>{children}</PaidLinksContext.Provider>;
}

/** True when a store link on this build carries a tracking tag. */
export function usePaidLinks(): boolean {
  return useContext(PaidLinksContext);
}
