/**
 * watchForPerson: calls back once, the first time someone actually uses the page,
 * with a click or tap, a scroll by wheel, trackpad or finger, or a key press.
 *
 * Why it exists (the founder, 2026-11-30: "I'm so sick of these bots. It's whackamole."):
 * most of the "visitors" Web Analytics counts are crawlers driving a real Chrome. They
 * load a page and leave; they don't scroll or tap. Counting only the visits where
 * something a person does happened gives one number the crawlers don't inflate, so
 * nobody has to chase each new crawler to know whether more people are coming.
 *
 * It is a floor, not proof: a bot can script input. Browsers that say they are being
 * driven by a program (navigator.webdriver) are never counted. Input a page makes up
 * for itself is ignored (only events the browser marks isTrusted count), and so is a
 * page scrolled by script, which raises no wheel or touch event. Fires at most once
 * per browser tab, so a person reading ten pages is one event.
 *
 * Framework-free and safe to import anywhere: outside a browser it does nothing.
 */

export type PersonSignal = "click" | "touch" | "scroll" | "keys";

const SIGNALS = ["pointerdown", "touchstart", "wheel", "keydown"] as const;
const SEEN_KEY = "discovery:person-seen";

/** Start listening. Returns a function that stops listening. */
export function watchForPerson(onPerson: (how: PersonSignal) => void): () => void {
  if (typeof window === "undefined") return () => {};
  if (window.navigator?.webdriver) return () => {};
  if (seenThisTab()) return () => {};

  let done = false;
  const options: AddEventListenerOptions = { capture: true, passive: true };
  const stop = () => {
    for (const type of SIGNALS) window.removeEventListener(type, onSignal, options);
  };

  function onSignal(event: Event) {
    if (done || !event.isTrusted) return;
    done = true;
    stop();
    markSeen();
    onPerson(signalOf(event));
  }

  for (const type of SIGNALS) window.addEventListener(type, onSignal, options);
  return stop;
}

function signalOf(event: Event): PersonSignal {
  if (event.type === "wheel") return "scroll";
  if (event.type === "keydown") return "keys";
  if (event.type === "touchstart") return "touch";
  return (event as PointerEvent).pointerType === "touch" ? "touch" : "click";
}

// sessionStorage can be missing or throw (private windows, blocked storage). Then the
// guard is simply off: the page still counts once per page load, never more.
function seenThisTab(): boolean {
  try {
    return window.sessionStorage.getItem(SEEN_KEY) === "1";
  } catch {
    return false;
  }
}

function markSeen(): void {
  try {
    window.sessionStorage.setItem(SEEN_KEY, "1");
  } catch {
    // storage blocked: nothing to remember it in
  }
}
