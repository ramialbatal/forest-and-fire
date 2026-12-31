// The Earth itself: a satellite picture on a sphere, a blue rim, and a soft halo around it.

import {
  AddEquation, BackSide, CustomBlending, Mesh, OneFactor, ShaderMaterial, SphereGeometry, TextureLoader, ZeroFactor,
} from "../../vendor/three.js";

const VERTEX = `
  varying vec2 vUv;
  varying vec3 vNormal, vPosition;
  void main() {
    vUv = uv;
    vNormal = normalize(normalMatrix * normal);
    vec4 position4 = modelViewMatrix * vec4(position, 1.0);
    vPosition = position4.xyz;
    gl_Position = projectionMatrix * position4;
  }`;

const LAND = `
  uniform sampler2D picture;
  uniform float ready;
  varying vec2 vUv;
  varying vec3 vNormal, vPosition;
  void main() {
    vec3 color = mix(vec3(0.030, 0.043, 0.094), texture2D(picture, vUv).rgb, ready);
    float edge = 1.0 - max(0.0, dot(vNormal, normalize(-vPosition)));
    color *= 1.12 - 0.45 * edge;
    color += vec3(0.16, 0.34, 0.85) * pow(edge, 3.2) * 0.75;
    gl_FragColor = vec4(color, 1.0);
  }`;

const HALO = `
  varying vec3 vNormal, vPosition;
  void main() {
    float glow = max(0.0, dot(-vNormal, normalize(-vPosition)));
    gl_FragColor = vec4(vec3(0.09, 0.17, 0.42) * pow(glow, 3.0) * 2.2, 1.0);
  }`;

const loader = new TextureLoader();

/** A material that shows a picture on (part of) the globe. Plain sea colour until the picture is there. */
export const landMaterial = () =>
  new ShaderMaterial({ vertexShader: VERTEX, fragmentShader: LAND, uniforms: { picture: { value: null }, ready: { value: 0 } } });

/**
 * Load a picture into a land material. @param {ShaderMaterial} material @param {string} url
 * @param {import("three").WebGLRenderer} renderer
 */
export async function setPicture(material, url, renderer) {
  const texture = await loader.loadAsync(url);
  texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  material.uniforms.picture.value = texture;
  material.uniforms.ready.value = 1;
}

/** @param {import("./view.js").View} view */
export function addPlanet(view) {
  const material = landMaterial();
  view.globe.add(new Mesh(new SphereGeometry(1, 256, 128), material));
  view.addFixed(
    new Mesh(
      new SphereGeometry(1.17, 64, 48),
      new ShaderMaterial({
        vertexShader: VERTEX,
        fragmentShader: HALO,
        side: BackSide,
        transparent: true,
        depthWrite: false,
        // Add light to the page behind the canvas without making the canvas itself opaque.
        blending: CustomBlending,
        blendEquation: AddEquation,
        blendSrc: OneFactor,
        blendDst: OneFactor,
        blendSrcAlpha: ZeroFactor,
        blendDstAlpha: OneFactor,
      }),
    ),
  );
  setPicture(material, "data/earth/globe.jpg", view.renderer).catch(console.error); // the globe still works without it
}
