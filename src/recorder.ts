// THROWAWAY PROTOTYPE (grilling on tracking signals). Records the camera video plus what Kynesis saw,
// so clips can be replayed and scored offline. Not production code: the real recorder is a ticket.
import type { FinderResult } from "./cubeFinder";
import type { Observation } from "./findMove";
import type { TrackerDetails, TrackerStatus } from "./turnTracker";

type Entry =
  | { t: number; kind: "reading"; obs: string; status: TrackerStatus | null; check: string | null; heldMs: number | null }
  | { t: number; kind: "finder"; faces: { face: string; outline: { x: number; y: number }[] }[]; points: [string, number, number, number][] };

export interface Recorder {
  reading(observation: Observation, tracked: { status: TrackerStatus; details: TrackerDetails } | null): void;
  finder(result: FinderResult): void;
}

const r1 = (n: number) => Math.round(n * 10) / 10;

export function mountRecorder(video: HTMLVideoElement): Recorder {
  const box = document.createElement("section");
  box.className = "recorder";
  box.innerHTML = `
    <h2>Record a test clip (prototype)</h2>
    <label>Moves you will do, in order<br /><input id="rec-moves" size="40" placeholder="R U R' U'" /></label><br />
    <label>Camera position <select id="rec-camera"><option>normal</option><option>high, looking down</option><option>other</option></select></label><br />
    <label>Notes <input id="rec-notes" size="40" placeholder="light, speed, hold…" /></label><br />
    <button id="rec-toggle" type="button">Start recording</button> <span id="rec-status" role="status"></span>`;
  document.querySelector("aside")!.prepend(box);
  const button = box.querySelector<HTMLButtonElement>("#rec-toggle")!;
  const status = box.querySelector<HTMLElement>("#rec-status")!;

  let media: MediaRecorder | null = null;
  let chunks: Blob[] = [];
  let log: Entry[] = [];
  let t0 = 0;

  const save = (blob: Blob, name: string) => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
  };

  button.onclick = () => {
    if (media) {
      media.stop();
      return;
    }
    const stream = (video.srcObject as MediaStream | null) ?? (video as HTMLVideoElement & { captureStream(): MediaStream }).captureStream();
    const type = ["video/webm;codecs=vp9", "video/webm", "video/mp4"].find((m) => MediaRecorder.isTypeSupported(m)) ?? "";
    media = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 8_000_000 });
    chunks = [];
    log = [];
    media.ondataavailable = (e) => {
      if (e.data.size) chunks.push(e.data);
    };
    media.onstop = () => {
      const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
      const ext = type.includes("mp4") ? "mp4" : "webm";
      save(new Blob(chunks, { type }), `kynesis-${stamp}.${ext}`);
      const meta = {
        moves: box.querySelector<HTMLInputElement>("#rec-moves")!.value,
        camera: box.querySelector<HTMLSelectElement>("#rec-camera")!.value,
        notes: box.querySelector<HTMLInputElement>("#rec-notes")!.value,
        video: { width: video.videoWidth, height: video.videoHeight, mimeType: type },
        log,
      };
      save(new Blob([JSON.stringify(meta)], { type: "application/json" }), `kynesis-${stamp}.json`);
      media = null;
      button.textContent = "Start recording";
      status.textContent = `Saved ${log.length} entries. Check your Downloads folder.`;
    };
    t0 = performance.now();
    media.start(1000);
    button.textContent = "Stop and save";
    status.textContent = "Recording…";
  };

  return {
    reading(observation, tracked) {
      if (!media) return;
      log.push({
        t: r1(performance.now() - t0),
        kind: "reading",
        obs: observation.map((c) => (c === null ? "." : String(c))).join(""),
        status: tracked?.status ?? null,
        check: tracked?.details.check ? JSON.stringify(tracked.details.check) : null,
        heldMs: tracked?.details.settling ? Math.round(tracked.details.settling.heldMs) : null,
      });
    },
    finder(result) {
      if (!media) return;
      log.push({
        t: r1(performance.now() - t0),
        kind: "finder",
        faces: result.sighting.faces.map((f) => ({ face: f.face, outline: f.outline.map((p) => ({ x: r1(p.x), y: r1(p.y) })) })),
        points: result.points.map((p) => [p.label, r1(p.x), r1(p.y), Math.round(p.visibility * 100) / 100]),
      });
    },
  };
}
