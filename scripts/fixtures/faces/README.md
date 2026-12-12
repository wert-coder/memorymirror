# Synthetic face fixtures

These six portraits are generated images of people who do not exist. They are **not photographs of
real people** and contain no real person's face, name, or biometric data.

They come from the [Synthetic Identity Faces
dataset](https://huggingface.co/datasets/willalexm/synthetic-identity-faces) by `willalexm`, which is
licensed under [CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/). The dataset was built for
face-recognition work without photographs of real people. Each fixture is the dataset's plain
passport-style base image for a different synthetic identity:

| File | Dataset identity | Role in the test |
| --- | --- | --- |
| `synthetic-01.jpg` | `id0000` | Enrolled as Alpha |
| `synthetic-02.jpg` | `id0001` | Enrolled as Bravo |
| `synthetic-03.jpg` | `id0005` | Impostor |
| `synthetic-04.jpg` | `id0008` | Impostor |
| `synthetic-05.jpg` | `id0009` | Impostor |
| `synthetic-06.jpg` | `id0013` | Impostor |

The files were re-encoded to 768 × 768 JPEG with all metadata removed. The test draws them onto a
canvas and exposes that canvas as a virtual camera through `getUserMedia`, so the real face pipeline
runs end to end without a physical camera or a real face.

## Why these files

- Real portraits are biometric personal data. Generated portraits let the test stay realistic
  without placing anyone's face in the repository or its history.
- Several distinct identities let the test prove that enrolling one person does not make every
  other face match them.
- Frontal, well-lit faces keep the test deterministic. A real camera has more variation; the test
  includes a rotated, zoomed, and tinted view of the same face to approximate that.
- The fixtures are small, and their provenance and licence are documented.

To replace a fixture, use another base image from the same dataset, keep the face large in the frame,
and re-encode with metadata removed. A face smaller than about 100 px in the 720 × 1280 virtual frame
will not reliably enter the recognition pipeline.

## Attribution

> Synthetic Identity Faces dataset, by `willalexm`.
> <https://huggingface.co/datasets/willalexm/synthetic-identity-faces>
> Licensed under CC-BY-4.0.
