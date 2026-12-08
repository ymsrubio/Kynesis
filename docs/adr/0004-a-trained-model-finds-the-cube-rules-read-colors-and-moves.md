# A trained model finds the cube; rules read colors and Moves

The **Cube finder** (ADR 0003) is a trained pose model from day one, not a hand-written reader of the **Guide**. It finds the **Speedcube** anywhere in the frame, at any angle, with fingers in the way, which hand-written rules cannot do. A working model already exists: the open-weights "you-only-cube-once" model from the magic-stew project, a YOLO26m pose model that marks the cube's corners and names each sticker's color. Kynesis runs it in the browser with ONNX Runtime Web (WebGPU, falling back to WASM), so ADR 0001 still holds. Reading colors and working out **Moves** stay hand-written rules, because given clean **Sightings** they are plain logic that needs no training data and is easy to debug. This supersedes ADR 0002.

## How the pieces fit

- **Where:** the model runs as often as it can and says where each **Sticker** is. Our own code turns its output into a **Sighting**.
- **Colors:** **Calibration** stays, once per session. Between model runs, Kynesis reads the color at the last known sticker positions on every frame and matches it to the calibrated colors. This is far cheaper than the model, so colors are read on every frame even when the model can't keep up. The model's own color names act as a cross-check.
- **Moves:** rules compare sticker colors before and after and find the **Move** that explains the change. A trained move model comes later, only where the rules fail, and those failures become its training data.

## Licensing

- The weights on Hugging Face (`joongpa/you-only-cube-once`) are marked MIT. The magic-stew GitHub repository has no license, so Kynesis uses the weights and writes all of its own code. It copies nothing from magic-stew's `web/` or `pose-fitter/`.
- Kynesis converts the MIT `best.pt` to ONNX itself, instead of shipping the unlicensed `.onnx` files from magic-stew's demo. The project owner will ask the author to license the repository or confirm the demo's ONNX files are MIT, so Kynesis can switch to the newest weights. The Hugging Face `best.pt` (2026-11-20) may be older than the model in the demo.
- Ultralytics states that models trained with its tools are AGPL-3.0. Kynesis is open source and will be licensed AGPL-3.0, so this does not block it.

## Considered Options

- **Hand-written Cube finder reading the Guide first, model later (ADR 0002 and 0003's plan)**: rejected. It needed a fixed tilted hold and a solved cube to calibrate, and the code would be thrown away once a model arrived. With a working model already available, building it first costs less.
- **Train our own model before shipping anything**: rejected for now. Weeks of collecting and labelling would pass before anything worked. Our own training comes later, to fine-tune on stickerless cubes or make a smaller, faster model, using Blender renders, licensed public sets and the owner's own clips. No **Smart cube** is planned.
- **A model for everything, including Moves**: deferred. Needs move-labelled video Kynesis doesn't have, and is hard to debug.
- **Drop Calibration and trust the model's colors**: rejected. The model is too slow to name colors on every frame, and red/orange and white/yellow are where models slip in unusual light.

## Consequences

- The model files are large (about 85 MB for the pose model, 11 MB for the box finder). They download once and are then cached. The first visit is slow on a slow connection.
- Speed is the open risk: the medium-size model is slow without WebGPU. The calibrated color reads cover the gap; a smaller model trained by Kynesis is the long-term fix.
- The Guide-based calibration check (the dark-gap test that fails on stickerless cubes, #14) is replaced, not fixed. Calibration reads colors at the Cube finder's sticker positions.
- Tests replay short committed clips of the owner's stickerless cube, alongside the generated clip.
