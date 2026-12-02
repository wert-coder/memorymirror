# Face fixtures

These portraits are test inputs for `npm run test:faces`. They are not bundled with the app and are
never uploaded anywhere. The test draws them onto a canvas and exposes that canvas as a virtual
camera through `getUserMedia`, so the real face pipeline runs end to end without a physical camera.

All six images are public-domain NASA portraits, downloaded from Wikimedia Commons:

| File | Person | Source |
| --- | --- | --- |
| `synthetic-01.jpg` | Synthetic One | [NASA portrait](https://commons.wikimedia.org/wiki/File:Synthetic One_Carol_Portrait One_(cropped).jpg), cropped to a head-and-shoulders view |
| `synthetic-02.jpg` | Synthetic Two | [NASA portrait](https://commons.wikimedia.org/wiki/File:Synthetic Two_Portrait Two_-_1978_(close_up_cropped).jpg), resized |
| `synthetic-03.jpg` | Synthetic Three | [NASA portrait](https://commons.wikimedia.org/wiki/File:Synthetic Three_Portrait Three_(1984).jpg), resized |
| `synthetic-05.jpg` | Synthetic Five | [NASA portrait](https://commons.wikimedia.org/wiki/File:Synthetic Five_Shoji_Portrait Five_%28NASA%29.jpg), resized |
| `synthetic-04.jpg` | Synthetic Four | [NASA portrait](https://commons.wikimedia.org/wiki/File:Synthetic Four_Portrait Four,_official_portrait.jpg), resized |
| `synthetic-06.jpg` | Synthetic Six | [NASA portrait](https://commons.wikimedia.org/wiki/File:Portrait Six.jpg), resized |

NASA images are not copyrighted in the United States. The people shown are public figures; their
appearance here is only to verify that different faces are separated correctly. The test enrols Synthetic One
and Synthetic Two. Synthetic Three, Synthetic Five, Synthetic Four, and Synthetic Six are never enrolled.

## Why these files

- Several identities let the test prove that enrolling one person does not make every other face
  match them.
- Frontal, well-lit portraits keep the test deterministic. A real camera has more variation; the test
  includes a rotated, zoomed, and tinted view of the same person to approximate that.
- The unenrolled portraits are impostors from different backgrounds. They catch a threshold that is
  too loose without needing another enrolment flow.
- The fixtures are small enough to keep the repository and CI fast (about 1 MB in total).

To replace a fixture, use a face that fills a good part of the frame. The canvas test draws the
portrait at webcam distance; a face smaller than about 100 px in the 720 × 1280 virtual frame will
not reliably enter the recognition pipeline.
