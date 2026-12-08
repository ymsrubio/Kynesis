import type { Backend } from "./backend";
import { loadCubeModels, MODEL_FILES } from "./cubeModels";
import { regionToTensor, wholeFrame, type Region } from "./frameTensor";
import { cropAround, decodeCubeBox, decodePoints, type CubeBox, type CubePoint } from "./modelOutput";
import { buildSighting, type Sighting } from "./sighting";

export type { CubeBox, CubePoint, PointLabel } from "./modelOutput";
export type { SightedFace, SightedSticker, Sighting, StickerColor } from "./sighting";

/** What the Cube finder saw in one frame. */
export interface FinderResult {
  /** Where the cube is, or null when the box model found none. */
  readonly cube: CubeBox | null;
  /** The square of the frame the pose model looked at: around the cube, or the whole frame when no cube was found. */
  readonly view: Region;
  /** What later steps read: each face in view and its stickers, seen or hidden. */
  readonly sighting: Sighting;
  /** The model's raw marks behind the Sighting, in video-frame pixels, for the debug overlay. */
  readonly points: readonly CubePoint[];
  readonly boxMs: number;
  readonly poseMs: number;
}

/**
 * Finds the Speedcube in a video frame (ADR 0003, 0004). Everything that reads the cube goes through
 * this interface, so the model behind it can change without touching its users.
 */
export interface CubeFinder {
  readonly backend: Backend;
  find(video: HTMLVideoElement): Promise<FinderResult>;
}

/** The model-backed Cube finder: the box model finds the cube, then the pose model marks points in a crop around it. */
export async function createCubeFinder(order: readonly Backend[]): Promise<CubeFinder> {
  const models = await loadCubeModels(order);
  const canvas = document.createElement("canvas");
  return {
    backend: models.backend,
    async find(video) {
      const frame = wholeFrame(video.videoWidth, video.videoHeight);
      const box = await models.runBox(regionToTensor(video, canvas, frame, MODEL_FILES.box.size));
      const cube = decodeCubeBox(box.data, frame, MODEL_FILES.box.size);
      const view = cube ? cropAround(cube) : frame;
      const pose = await models.runPose(regionToTensor(video, canvas, view, MODEL_FILES.pose.size));
      const points = decodePoints(pose.data, view, MODEL_FILES.pose.size);
      return { cube, view, sighting: buildSighting(points), points, boxMs: box.ms, poseMs: pose.ms };
    },
  };
}
