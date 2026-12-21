"use client";

/**
 * The artist's one key, on the ladder (lib/artist-ladder-rules.ts; the founder, 2026-11-23, board #1162), the same on
 * the website, the iPhone app's page and the Mac app's window:
 *
 *   Save          nothing yet: keep them to come back to (the bookmark; they wait in Saved, round Save)
 *   ✓ Saved ⌄     saved: its menu follows them, or takes the save away
 *   ✓ Following ⌄ following, by owning a record of theirs or by choice: its menu unfollows (only the news stops)
 *   + Follow      an artist you own and unfollowed
 *
 * One request for where the person stands once mounted (signed in on the website; always in the apps, which carry the
 * person's device sign-in rather than the website's session: `app`). Until it answers, the website draws the key as it
 * is for someone signed out, Save, from the first frame (board #1472: the page is built for everyone, and a key that
 * appeared after the page drew was a thing arriving late); only a browser that was signed in last time
 * (html[data-who="in"], the root layout's mark, as the masthead draws by it) holds its place unseen until it knows,
 * never guessing Save for someone who follows them (the founder saw Gordi flip from Save to Following, 2026-11-23;
 * _taste/profile-head.module.css .acts [data-until]). In the apps, always signed in, it holds until it knows.
 * Then every press flips the key at once and
 * puts it back if the save fails; signed out, a press goes to sign-in and back (/api/follows answers 401). The menu is
 * the house menu every page button uses (Buy's). On the shared outlined Button, as Preview beside it.
 */

import { Fragment, useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { Button } from "@/app/_taste/Button";
import { Say, Glyph, ICON, KeyStates, Menu, MenuItem } from "@discovery/cassette-kit";
import { missed } from "@/lib/fetch-missed";

type Level = "none" | "saved" | "following";
type Standing = { level: Level; owned: boolean };

const asStanding = (d: unknown): Standing | null => {
  const x = d as { level?: unknown; owned?: unknown } | null;
  return x && (x.level === "none" || x.level === "saved" || x.level === "following")
    ? { level: x.level, owned: x.owned === true }
    : null;
};

export function ArtistKey({ slug, name, source, app }: { slug: string; name: string; source: string; app: boolean }) {
  const [st, setSt] = useState<Standing>({ level: "none", owned: false });
  const [busy, setBusy] = useState(false);
  const [heard, setHeard] = useState(false);
  const { status } = useSession();
  const asks = app || status === "authenticated";
  // the key says something once it knows: signed out on the website at once, otherwise when its question is answered
  const known = asks ? heard : status !== "loading";

  // only someone signed in stands anywhere: on the website nobody else's visit asks; the apps are always signed in
  useEffect(() => {
    if (!asks) return;
    let alive = true;
    fetch(`/api/follows?${new URLSearchParams({ type: "artist", id: slug })}`)
      .then((r) => (r.ok ? r.json() : missed(r, null)))
      .then((d) => {
        const s = asStanding(d);
        if (alive && s) setSt(s);
      })
      .catch(() => {})
      .finally(() => alive && setHeard(true));
    return () => {
      alive = false;
    };
  }, [slug, asks]);

  const act = async (method: "POST" | "DELETE", body: Record<string, string>, guess: Level) => {
    if (busy) return;
    const was = st;
    setSt({ ...st, level: guess });
    setBusy(true);
    try {
      const res = await fetch("/api/follows", {
        method,
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ type: "artist", id: slug, ...body }),
      });
      if (res.status === 401) {
        window.location.href = `/sign-in?callbackUrl=${encodeURIComponent(window.location.pathname)}`;
        return;
      }
      setSt((res.ok && asStanding(await res.json().catch(() => null))) || was);
    } catch {
      setSt(was);
    } finally {
      setBusy(false);
    }
  };
  const save = () => act("POST", { level: "saved", source }, "saved");
  const follow = () => act("POST", { level: "following", source }, "following");
  const unfollow = () => act("DELETE", { action: "unfollow" }, "none");
  const remove = () => act("DELETE", { action: "remove" }, "none");

  if (st.level === "saved" || st.level === "following") {
    const word = st.level === "saved" ? "Saved" : "Following";
    return (
      <Menu
        trigger="button"
        give="keep"
        align="start"
        label={`${name}: ${word.toLowerCase()}`}
        buttonLabel={`${word} ${name}`}
        title={
          // the key's words before it was saved, held with its words now, so it keeps its size either way (the
          // founder, 2026-12-04); the menu's chevron is the menu's own
          <KeyStates
            now={
              <>
                <Glyph name={st.level === "saved" ? "bookmark" : "check"} filled={st.level === "saved"} size={14} />
                {word}
              </>
            }
            held={[
              <Fragment key="before">
                {/* a key's glyph is sized by the key (1.25em of its letters), whatever it is drawn at */}
                {st.level === "saved" ? <Glyph name="bookmark" size={ICON.small} /> : <Glyph name="plus" size={ICON.small} />}
                {st.level === "saved" ? "Save" : "Follow"}
              </Fragment>,
            ]}
          />
        }
      >
        {st.level === "saved" ? (
          <>
            <MenuItem onPick={follow}>Follow</MenuItem>
            <MenuItem onPick={remove}>Remove from Saved</MenuItem>
          </>
        ) : (
          <MenuItem onPick={unfollow}>Unfollow</MenuItem>
        )}
      </Menu>
    );
  }

  // an artist you own and unfollowed takes Follow back; anyone else starts at Save
  const word = st.owned ? "Follow" : "Save";
  return (
    <Button
      look="line"
      give="word"
      icon={<Glyph name={st.owned ? "plus" : "bookmark"} size={14} />}
      aria-label={`${word} ${name}`}
      holds={!known && app}
      data-until={!known && !app ? "" : undefined}
      states={[<Say key="now" whole={word} />, <Say key="after" whole={st.owned ? "Following" : "Saved"} />]}
      onClick={st.owned ? follow : save}
    >
      <Say whole={word} />
    </Button>
  );
}
