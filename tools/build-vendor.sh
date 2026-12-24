#!/bin/sh
# Rebuilds vendor/ and fonts/ from the packages in package.json. Run from the repo root after `npm install`.
set -e
npx esbuild tools/vendor-three.js --bundle --format=esm --minify --legal-comments=eof --outfile=vendor/three.js
npx esbuild node_modules/stemmer/index.js --bundle --format=esm --minify --legal-comments=eof --outfile=vendor/stemmer.js
cp node_modules/gsap/dist/gsap.min.js node_modules/gsap/dist/ScrollTrigger.min.js vendor/
cp node_modules/lenis/dist/lenis.mjs vendor/lenis.mjs
F=node_modules/@fontsource-variable
cp $F/big-shoulders-display/files/big-shoulders-display-latin-wght-normal.woff2 \
   $F/familjen-grotesk/files/familjen-grotesk-latin-wght-normal.woff2 \
   $F/familjen-grotesk/files/familjen-grotesk-latin-wght-italic.woff2 \
   $F/martian-mono/files/martian-mono-latin-wght-normal.woff2 fonts/
echo "vendor/ and fonts/ rebuilt"
