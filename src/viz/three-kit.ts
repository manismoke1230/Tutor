/* The slice of three.js the hero uses, re-exported by name. The hero loads
 * this module lazily; naming the imports lets the bundler drop the rest of
 * three (a namespace import keeps all of it: ~766 KB vs ~586 KB minified). */
export {
  EdgesGeometry,
  Euler,
  ExtrudeGeometry,
  GreaterDepth,
  Group,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  Path,
  PerspectiveCamera,
  Plane,
  Scene,
  Shape,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';
export { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
export { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
export { LineMaterial } from 'three/addons/lines/LineMaterial.js';
