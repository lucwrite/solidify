import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { STLExporter } from "three/addons/exporters/STLExporter.js";

/**
 * STL has no concept of color/texture (geometry only), so this
 * intentionally discards the GLB's material/texture data — that's expected,
 * not a bug. Anyone wanting color should download the GLB directly instead.
 */
export async function downloadAsStl(glbUrl: string, filename: string) {
  const loader = new GLTFLoader();
  const gltf = await loader.loadAsync(glbUrl);

  const exporter = new STLExporter();
  // Despite the JSDoc saying ArrayBuffer, binary:true actually returns a DataView.
  const stlData = exporter.parse(gltf.scene, { binary: true }) as unknown as DataView;

  const blob = new Blob([stlData.buffer as ArrayBuffer], { type: "model/stl" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename.endsWith(".stl") ? filename : `${filename}.stl`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
