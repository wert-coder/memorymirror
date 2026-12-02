# Face fixtures

These portraits are test inputs for `npm run test:faces`. They are not bundled with the app and are
never uploaded anywhere. The test draws them onto a canvas and exposes that canvas as a virtual
camera through `getUserMedia`, so the real face pipeline runs end to end without a physical camera.

All three images are public-domain NASA portraits, downloaded from Wikimedia Commons:

| File | Person | Source |
| --- | --- | --- |
| `mae-jemison.jpg` | Mae Jemison | [NASA portrait](https://commons.wikimedia.org/wiki/File:Mae_Carol_Jemison_(cropped).jpg), cropped to a head-and-shoulders view |
| `guion-bluford.jpg` | Guion Bluford | [NASA portrait](https://commons.wikimedia.org/wiki/File:Guion_Bluford_-_1978_(close_up_cropped).jpg), resized |
| `sally-ride.jpg` | Sally Ride | [NASA portrait](https://commons.wikimedia.org/wiki/File:Sally_Ride_(1984).jpg), resized |

NASA images are not copyrighted in the United States. The people shown are public figures; their
appearance here is only to verify that different faces are separated correctly. The test names used
in the UI are Mae, Guion, and (for the unenrolled third face) no name.

## Why these files

- Three identities let the test prove that enrolling one person does not make every other face match
  them. The third portrait is never enrolled.
- Frontal, well-lit portraits keep the test deterministic. A real camera has more variation; the test
  includes a rotated, zoomed, and tinted view of the same person to approximate that.
- The fixtures are small enough to keep the repository and CI fast (under 1 MB in total).

To replace a fixture, use a face that fills a good part of the frame. The canvas test draws the
portrait at webcam distance; a face smaller than about 100 px in the 720 × 1280 virtual frame will
not reliably enter the recognition pipeline.
