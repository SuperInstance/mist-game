// Shim so the shared engine's `import { create } from 'zustand'` resolves to
// zustand's vanilla store factory instead of the React-bound entry point.
// The mist engine never uses the React hook API — only getState / setState /
// subscribe — and zustand/vanilla's createStore provides exactly that with
// the same call signature. Keeps React out of the static web bundle.
//
// Imports the package file directly because the esbuild `--alias:zustand=…`
// that maps 'zustand' to this shim would otherwise also rewrite the
// 'zustand/vanilla' subpath import.
export { createStore as create } from '../../node_modules/zustand/esm/vanilla.mjs';
