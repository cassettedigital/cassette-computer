/**
 * The founder's words for the problem reports switch and the note box's line about the app's log (2026-12-19),
 * kept in one place for the code that draws them: the switch (dashboard/account/DiagnosticsToggle.tsx), the
 * settings finder (settings/_parts/find.ts) and the note box (components/ReportProblem.tsx). Help and the privacy
 * page say the same in their own sentences.
 */

/** The switch on Account > You that sends problem reports and lets a note carry the app's log. */
export const PROBLEM_REPORTS_SWITCH = "Send problem reports";

/** The note box in the computer app, while the hub has read the switch as on: the log goes with the note. */
export const NOTE_LOG_GOES = "The end of the app’s log goes with your note. It can include song and folder names.";

/** The note box in the computer app, while the switch is off or not known (fails closed): the note goes alone. */
export const NOTE_LOG_STAYS = `Only your note is sent. Turn on ${PROBLEM_REPORTS_SWITCH} to include the app’s log.`;
