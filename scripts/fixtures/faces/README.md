# Face fixtures

These portraits are test inputs for `npm run test:faces`. They are not bundled with the app and are
never uploaded anywhere. The test draws them onto a canvas and exposes that canvas as a virtual
camera through `getUserMedia`, so the real face pipeline runs end to end without a physical camera.

All six images are public-domain NASA portraits, downloaded from Wikimedia Commons:

| File | Person | Source |
| --- | --- | --- |
| `mae-jemison.jpg` | Mae Jemison | [NASA portrait](https://commons.wikimedia.org/wiki/File:Mae_Carol_Jemison_(cropped).jpg), cropped to a head-and-shoulders view |
| `guion-bluford.jpg` | Guion Bluford | [NASA portrait](https://commons.wikimedia.org/wiki/File:Guion_Bluford_-_1978_(close_up_cropped).jpg), resized |
| `sally-ride.jpg` | Sally Ride | [NASA portrait](https://commons.wikimedia.org/wiki/File:Sally_Ride_(1984).jpg), resized |
| `ellison-onizuka.jpg` | Ellison Onizuka | [NASA portrait](https://commons.wikimedia.org/wiki/File:Ellison_Shoji_Onizuka_%28NASA%29.jpg), resized |
| `kalpana-chawla.jpg` | Kalpana Chawla | [NASA portrait](https://commons.wikimedia.org/wiki/File:Kalpana_Chawla,_official_portrait.jpg), resized |
| `john-herrington.jpg` | John Herrington | [NASA portrait](https://commons.wikimedia.org/wiki/File:Herrington.jpg), resized |

NASA images are not copyrighted in the United States. The people shown are public figures; their
appearance here is only to verify that different faces are separated correctly. The test enrols Mae
and Guion. Sally, Ellison, Kalpana, and John are never enrolled.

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
