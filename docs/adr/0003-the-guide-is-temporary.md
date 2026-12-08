> Partly superseded by ADR 0004: the first Cube finder is a trained model that finds the cube at any angle, not the Guide. The Cube finder as one swappable step still holds.

# The Guide is temporary, so finding the cube is one swappable step

The long-term goal is for Kynesis to follow the **Speedcube** wherever and however the **Cuber** holds it, at any angle, while it turns. The MVP doesn't do this. The cuber holds the cube inside the **Guide**, so Kynesis reads fixed places in the frame and never searches for the cube.

So that the Guide can be replaced without rewriting what builds on it, finding the cube is its own step with one job: given a video frame, say where each visible **Sticker** is. Everything downstream (**Calibration**, reading stickers, detecting **Moves**) asks that step where the stickers are. Nothing downstream assumes the Guide's fixed square. The first version of the step answers from the Guide. A later version will find the cube anywhere in the frame and return the same kind of answer.

The step must not depend on dark gaps between stickers. Stickerless cubes, whose colored plastic runs to the edge of each piece, are common among speedcubers, and the first calibration code rejected every face of one because it looked for those gaps (#14). On a stickerless cube, "sticker" still means one colored square on a face.

## Considered Options

- **Keep the Guide baked into each feature**: rejected. It is simplest today, but calibration, sticker reading and move detection would each assume the fixed square, and following the cube at any angle would mean rewriting all of them.
- **Find the cube at any angle from the start**: rejected for the MVP. Locating the cube and working out its tilt, with hands covering parts of it, is the kind of problem ADR 0002 expects to need trained models and labelled video, which Kynesis doesn't have yet.

## Consequences

- Ticket #3 (reading the visible stickers) and the fix for #14 build on this step, not on the Guide's square directly.
- Following the cube at any angle is tracked as later work in #16. It replaces this one step, ideally with no change to anything that uses it.
