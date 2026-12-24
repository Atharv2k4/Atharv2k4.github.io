# Atharv Yadav, portfolio

Live at https://atharv2k4.github.io

A static site: plain HTML, CSS and JavaScript, no framework and no backend. Three small neural networks run in the visitor's browser: one drives the 3D robot arm, one is trained live in "Run the loop yourself", one looks for spots in test images in the MedFusion AI section.

## Files

```
index.html                    home page (all text is in here and readable without JavaScript)
projects/autodidact.html      case study
404.html  robots.txt  sitemap.xml  favicon.svg
assets/
  Atharv_Yadav_CV.pdf         the file behind every CV button
  css/style.css               all styling; night and day colours are at the top
  js/light.js                 sets night or day before the page is drawn
  js/main.js                  menu, light switch, failed-prints grid, "Ask this page", loads the arm
  js/arm.js                   3D arm (built from src, includes three.js)
  js/loop.js, loop-worker.js  the learning loop (built from src)
  js/spot.js                  the scan game (built from src)
  fonts/                      one variable font, licence included
  img/                        still images of the arm for both themes, screenshot, link preview
  img/cell/                   the two-arm robot from 33 angles, large and small (s) versions
src/                          readable source of the demos, see src/README.md
```

## Change things

**Text.** Edit `index.html`. "Ask this page" searches every element marked `data-passage`, so new text with that attribute becomes searchable by itself.

**CV.** Overwrite `assets/Atharv_Yadav_CV.pdf`, same name.

**Paper link.** When the DOI is known, add a link next to "Code on GitHub" in the `#paper` section.

**Colours.** Edit the variables at the top of `assets/css/style.css`. The arm's table colours are `NIGHT` and `DAY` in `src/arm.src.js`.

**Demos.** Edit the files in `src/`, then:

```
cd src
npm install
npm run build
```

## Slow devices

The page first shows a still image. The arm (about 160 KB compressed) loads after everything else, and not at all with reduced motion, data saver, 2 GB of memory, 2 processor cores or no WebGL. While running it pauses off screen, and if it cannot keep up it lowers the resolution, then drops shadows, then goes back to the still image. The learning loop trains in a background thread.

## Security

There is no server, no login, no tracking and no third-party code or font: everything is served from this repository. Each page carries a Content Security Policy (the first lines of `<head>`) that only allows scripts from this site. An inline `<script>` or a script from another address will therefore not run; put code in a file under `assets/js/` instead.

Everything in this repository is public, including old commits. Do not add documents, phone numbers or keys.

## Going back to the previous design

The site as it was before the redesign is kept in the branch `original-site`. To show it again: GitHub, Settings, Pages, choose the branch `original-site`, Save. Choose `main` to return to this version.
