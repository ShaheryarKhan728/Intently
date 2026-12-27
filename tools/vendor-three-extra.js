// esbuild entry: add-ons only the Nook demo uses, kept out of the main bundle so the site loads fast.
// "three" stays external and resolves to vendor/three.js through the page's import map.
export { EXRLoader } from "three/examples/jsm/loaders/EXRLoader.js";
export { RectAreaLightUniformsLib } from "three/examples/jsm/lights/RectAreaLightUniformsLib.js";
export { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
export { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
export { N8AOPass } from "n8ao";
