/**
 * DashboardShellSkeleton — the full-viewport first-entry skeleton.
 *
 * This is what dashboard/loading.tsx renders. It is a static replica of the
 * workbench grid in DashboardShell.tsx so that, the instant a user clicks
 * "Dashboard", something dashboard-shaped appears (TopBar + Sidebar + content)
 * instead of the marketing homepage. Dimensions are copied from DashboardShell
 * (grid 56px / 1fr / 0; columns 236px / 1fr / 0) and TopBar (56px, brand lockup +
 * centered search well) so the swap to the real shell has no layout shift.
 */

import { Bone } from "@discovery/cassette-kit";
import { SidebarSkeleton } from "./SidebarSkeleton";
import { DashboardHomeSkeleton } from "./DashboardHomeSkeleton";
import styles from "./skeleton.module.css";

function TopBarSkeleton() {
  return (
    <header
      style={{
        gridColumn: "1 / 4",
        display: "flex",
        alignItems: "center",
        padding: "0 18px",
        borderBottom: "1px solid var(--cs-border)",
        background: "var(--cs-bg)",
      }}
    >
      {/* brand lockup: 24px mark + 80px wordmark */}
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <Bone w={24} h={24} />
        <Bone w={80} h={16} />
      </div>
      {/* search well (centered, max 540) */}
      <div style={{ flex: 1, maxWidth: 540, margin: "0 auto" }}>
        <Bone w="100%" h={36} />
      </div>
      <div style={{ width: 200 }} />
    </header>
  );
}

export function DashboardShellSkeleton() {
  return (
    <div
      aria-busy="true"
      style={{
        display: "grid",
        gridTemplateRows: "56px 1fr 0px",
        gridTemplateColumns: "236px 1fr 0px",
        height: "100vh",
        background: "var(--cs-bg)",
        color: "var(--cs-ink)",
      }}
    >
      <TopBarSkeleton />
      <SidebarSkeleton />
      <main
        style={{
          gridColumn: 2,
          overflowY: "auto",
          padding:
            "var(--cs-space-6) var(--cs-space-7) calc(var(--cs-space-7) + var(--cs-space-6))",
        }}
      >
        <DashboardHomeSkeleton />
      </main>
      <span className={styles.srOnly}>Loading your collection…</span>
    </div>
  );
}
