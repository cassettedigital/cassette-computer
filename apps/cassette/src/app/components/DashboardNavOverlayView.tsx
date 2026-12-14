"use client";

/**
 * What DashboardNavOverlay draws: the full-screen dashboard shell skeleton. Its own module so the old dashboard's
 * skeletons and their styling load only when someone heads into the dashboard, not with every page (board #1454).
 */

import { DashboardShellSkeleton } from "./skeleton/DashboardShellSkeleton";
import styles from "./DashboardNavOverlay.module.css";

export default function DashboardNavOverlayView() {
  return (
    <div className={styles.overlay} role="status" aria-busy="true" aria-label="Loading your library">
      <DashboardShellSkeleton />
    </div>
  );
}
