/**
 * Reading a file a person picked, so a browser that never hands over its contents ends in words, not a spinner.
 *
 * The founder's Safari (27.2 on the Mac, 2026-12-06) took a picked GIF, 700 KB or 3.6 MB, and never settled
 * `file.arrayBuffer()`: the account picture picker sat on "Uploading…" for good, its preview of the file stayed blank,
 * and nothing was reported, since a read that never ends never fails (BUG-1295). The same file read in a few
 * milliseconds in WebKit through a real file chooser, so the cause sits in that Safari and is not known. So each way of
 * reading gets a time limit, the next way is tried when one stalls or fails, and what each did is kept for the report.
 * Plain, so it can be tested.
 */

export type ReadWay = { name: string; read: () => Promise<ArrayBuffer> };
export type ReadTry = { way: string; ms: number; outcome: "read" | "stalled" | "failed"; said?: string };
export type ReadResult = { bytes: Uint8Array | null; tries: ReadTry[] };

/** Each way in turn, each given `limitMs`, until one reads the file; null bytes when none did. */
export async function readInTurn(ways: ReadWay[], limitMs: number, now: () => number = Date.now): Promise<ReadResult> {
  const tries: ReadTry[] = [];
  for (const way of ways) {
    const start = now();
    const got = await new Promise<{ bytes: ArrayBuffer } | { stalled: true } | { said: string }>((done) => {
      const late = setTimeout(() => done({ stalled: true }), limitMs);
      let work: Promise<ArrayBuffer>;
      try {
        work = way.read();
      } catch (e) {
        work = Promise.reject(e);
      }
      work.then(
        (bytes) => {
          clearTimeout(late);
          done({ bytes });
        },
        (e: unknown) => {
          clearTimeout(late);
          done({ said: e instanceof Error ? `${e.name}: ${e.message}` : String(e) });
        },
      );
    });
    const ms = now() - start;
    if ("bytes" in got) {
      tries.push({ way: way.name, ms, outcome: "read" });
      return { bytes: new Uint8Array(got.bytes), tries };
    }
    tries.push("said" in got ? { way: way.name, ms, outcome: "failed", said: got.said } : { way: way.name, ms, outcome: "stalled" });
  }
  return { bytes: null, tries };
}

/** The ways a browser reads a picked file: its own arrayBuffer(), the older FileReader, then its stream. */
export function pickedFileWays(file: Blob): ReadWay[] {
  return [
    { name: "arrayBuffer", read: () => file.arrayBuffer() },
    {
      name: "FileReader",
      read: () =>
        new Promise<ArrayBuffer>((done, fail) => {
          const reader = new FileReader();
          reader.onload = () => done(reader.result as ArrayBuffer);
          reader.onerror = () => fail(reader.error ?? new Error("FileReader failed"));
          reader.readAsArrayBuffer(file);
        }),
    },
    { name: "stream", read: () => new Response(file.stream()).arrayBuffer() },
  ];
}

/** What each way did, for a problem report: "arrayBuffer stalled 6.0 s, FileReader read in 12 ms". */
export function describeTries(tries: ReadTry[]): string {
  const took = (ms: number) => (ms >= 1000 ? `${(ms / 1000).toFixed(1)} s` : `${Math.round(ms)} ms`);
  return tries
    .map((t) =>
      t.outcome === "read" ? `${t.way} read in ${took(t.ms)}` : t.outcome === "stalled" ? `${t.way} stalled ${took(t.ms)}` : `${t.way} failed (${t.said})`,
    )
    .join(", ");
}
