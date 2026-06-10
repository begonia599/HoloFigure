import "./styles.css";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { FBXLoader } from "three/examples/jsm/loaders/FBXLoader.js";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { OutlinePass } from "three/examples/jsm/postprocessing/OutlinePass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";

const canvas = document.querySelector("#viewer");
const statusEl = document.querySelector("#status");
const statsEl = document.querySelector("#scene-stats");
const materialListEl = document.querySelector("#material-list");

const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  alpha: false,
  preserveDrawingBuffer: true,
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.02;
renderer.domElement.style.filter = "saturate(1.18) contrast(1.06)";

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x111419);

const camera = new THREE.PerspectiveCamera(35, 1, 0.01, 5000);
camera.position.set(0, 1.35, 4.2);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.target.set(0, 1.1, 0);
controls.autoRotateSpeed = 1.2;

const renderPass = new RenderPass(scene, camera);
const outlinePass = new OutlinePass(new THREE.Vector2(1, 1), scene, camera);
outlinePass.edgeStrength = 2.4;
outlinePass.edgeGlow = 0.0;
outlinePass.edgeThickness = 1.0;
outlinePass.pulsePeriod = 0;
outlinePass.visibleEdgeColor.set(0x161014);
outlinePass.hiddenEdgeColor.set(0x161014);
const bloomPass = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.25, 0.45, 0.82);
const outputPass = new OutputPass();
const composer = new EffectComposer(renderer);
composer.addPass(renderPass);
composer.addPass(outlinePass);
composer.addPass(bloomPass);
composer.addPass(outputPass);

const hemi = new THREE.HemisphereLight(0xddeeff, 0x22242a, 2.1);
const key = new THREE.DirectionalLight(0xffffff, 2.8);
key.position.set(3.6, 5.2, 4.0);
key.castShadow = true;

const fill = new THREE.DirectionalLight(0x9fc6ff, 1.0);
fill.position.set(-4.5, 2.0, -3.0);

const rim = new THREE.DirectionalLight(0x7db5ff, 1.5);
rim.position.set(-2.8, 3.2, -4.2);

const accent = new THREE.SpotLight(0xffffff, 0.0, 6.0, Math.PI / 5, 0.55, 1.5);
accent.position.set(0.0, 2.8, 2.4);

scene.add(hemi, key, fill, rim, accent);

const ground = new THREE.Mesh(
  new THREE.CircleGeometry(1.8, 96),
  new THREE.MeshStandardMaterial({ color: 0x252a31, roughness: 0.72, metalness: 0.0 }),
);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

let modelRoot = null;
let wireframe = false;
let postEnabled = true;
let outlineEnabled = true;
let silkHairEnabled = true;
let modelFrame = null;
let materialDefinitions = new Map();
const originalHairMaps = new Map();

const toonGradient = new THREE.DataTexture(
  new Uint8Array([
    156, 156, 164,
    198, 198, 206,
    234, 234, 240,
    255, 255, 255,
  ]),
  4,
  1,
  THREE.RGBFormat,
);
toonGradient.minFilter = THREE.NearestFilter;
toonGradient.magFilter = THREE.NearestFilter;
toonGradient.needsUpdate = true;

const whiteTexture = new THREE.DataTexture(new Uint8Array([255, 255, 255]), 1, 1, THREE.RGBFormat);
whiteTexture.needsUpdate = true;

const textureLoader = new THREE.TextureLoader();
const materialJsonFiles = [
  "Mat_EyeShadow_00.json",
  "Mat_FaceMask.json",
  "TohsakaRin_00_Mat_Body_D.json",
  "TohsakaRin_00_Mat_Body_S.json",
  "TohsakaRin_00_Mat_Body_Stockings.json",
  "TohsakaRin_00_Mat_EyeSpecular.json",
  "TohsakaRin_00_Mat_Face.json",
  "TohsakaRin_00_Mat_Gemstone.json",
  "TohsakaRin_00_Mat_Hair.json",
  "TohsakaRin_00_Mat_Metal.json",
  "TohsakaRin_00_Mat_Weapon.json",
];

const swatches = {
  Body: "#4b5d83",
  Face: "#d8a392",
  Hair: "#54312a",
  Weapon: "#8b929c",
  Metal: "#9aa5af",
  Gemstone: "#d33942",
  EyeSpecular: "#dfeaff",
  FaceMask: "#f0d5cc",
  EyeShadow: "#705f75",
  Stockings: "#2e3239",
};

const lightingPresets = {
  studio: {
    background: 0x111419,
    ground: 0x252a31,
    exposure: 0.96,
    bloom: 0.16,
    hemi: [0xdde8f7, 0x242830, 0.95],
    key: [0xffffff, 2.05, [3.6, 5.2, 4.0]],
    fill: [0x9fbfff, 0.38, [-4.5, 2.0, -3.0]],
    rim: [0x9fc8ff, 1.55, [-2.8, 3.2, -4.2]],
    accent: [0xffffff, 0.0, [0.0, 2.8, 2.4]],
  },
  display: {
    background: 0x17120f,
    ground: 0x302820,
    exposure: 0.98,
    bloom: 0.2,
    hemi: [0xffead0, 0x2d2520, 0.78],
    key: [0xfff2de, 2.1, [2.8, 4.6, 3.2]],
    fill: [0xffc991, 0.28, [-3.6, 1.8, 2.2]],
    rim: [0xffffff, 1.65, [-2.4, 2.8, -4.0]],
    accent: [0xffca72, 0.38, [0.2, 2.6, 2.0]],
  },
  neon: {
    background: 0x0a0d14,
    ground: 0x151927,
    exposure: 0.95,
    bloom: 0.48,
    hemi: [0x8fb7ff, 0x160f26, 1.15],
    key: [0xe7f1ff, 1.75, [2.8, 4.2, 3.8]],
    fill: [0xff4fb8, 1.55, [-3.4, 2.1, 2.4]],
    rim: [0x4fd7ff, 2.75, [-2.8, 3.0, -4.6]],
    accent: [0xff4fb8, 1.4, [0.0, 2.35, 2.1]],
  },
  warm: {
    background: 0x1c1713,
    ground: 0x34291f,
    exposure: 0.96,
    bloom: 0.16,
    hemi: [0xffe6c5, 0x30241e, 1.15],
    key: [0xffdb9a, 2.05, [3.2, 4.7, 3.4]],
    fill: [0x8fb3ff, 0.32, [-4.2, 2.2, 2.4]],
    rim: [0xfff7e8, 1.35, [-2.4, 3.3, -3.8]],
    accent: [0xffb35c, 0.32, [0.0, 2.6, 2.0]],
  },
};

const hairVariants = {
  original: null,
  Red: "Avatar_TohsakaRin_00_Hair_Color_Test_Red.png",
  Blue: "Avatar_TohsakaRin_00_Hair_Color_Test_Blue.png",
  Violet: "Avatar_TohsakaRin_00_Hair_Color_Test_Violet.png",
  Silver: "Avatar_TohsakaRin_00_Hair_Color_Test_Silver.png",
  Gold: "Avatar_TohsakaRin_00_Hair_Color_Test_Gold.png",
  EreshGold: "Avatar_TohsakaRin_00_Hair_Color_Test_EreshGold.png",
  EreshGoldLight: "Avatar_TohsakaRin_00_Hair_Color_Test_EreshGoldLight.png",
  EreshGoldWarm: "Avatar_TohsakaRin_00_Hair_Color_Test_EreshGoldWarm.png",
};

function setStatus(message) {
  statusEl.textContent = message;
}

function setActiveButton(containerSelector, value, attr) {
  document.querySelectorAll(`${containerSelector} button`).forEach((button) => {
    button.classList.toggle("active", button.dataset[attr] === value);
  });
}

function configureDirectional(light, config) {
  light.color.setHex(config[0]);
  light.intensity = config[1];
  light.position.set(...config[2]);
}

function applyLightingPreset(name) {
  const preset = lightingPresets[name] ?? lightingPresets.studio;
  scene.background.setHex(preset.background);
  ground.material.color.setHex(preset.ground);
  renderer.toneMappingExposure = preset.exposure;
  bloomPass.strength = postEnabled ? preset.bloom : 0.0;

  hemi.color.setHex(preset.hemi[0]);
  hemi.groundColor.setHex(preset.hemi[1]);
  hemi.intensity = preset.hemi[2];
  configureDirectional(key, preset.key);
  configureDirectional(fill, preset.fill);
  configureDirectional(rim, preset.rim);

  accent.color.setHex(preset.accent[0]);
  accent.intensity = preset.accent[1];
  accent.position.set(...preset.accent[2]);
  setActiveButton("#lighting-presets", name, "lighting");
}

function normalizeMaterialName(name) {
  return name.replace("::Material", "").replace(/^.*\//, "");
}

function materialKeyFromName(name) {
  if (name.includes("Body_Stockings")) return "Stockings";
  if (name.includes("Body")) return "Body";
  if (name.includes("FaceMask")) return "FaceMask";
  if (name.includes("Face")) return "Face";
  if (name.includes("Hair")) return "Hair";
  if (name.includes("Weapon")) return "Weapon";
  if (name.includes("Metal")) return "Metal";
  if (name.includes("Gemstone")) return "Gemstone";
  if (name.includes("EyeSpecular")) return "EyeSpecular";
  if (name.includes("EyeShadow")) return "EyeShadow";
  return "Body";
}

function loadTextureByName(name) {
  if (!name) return null;
  const texture = textureLoader.load(`/${name}.png`);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.flipY = true;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

function loadDataTextureByName(name) {
  const texture = loadTextureByName(name);
  if (texture) {
    texture.minFilter = THREE.LinearFilter;
    texture.magFilter = THREE.LinearFilter;
  }
  return texture;
}

async function loadMaterialDefinitions() {
  const definitions = new Map();
  await Promise.all(
    materialJsonFiles.map(async (fileName) => {
      const response = await fetch(`/Materials/${fileName}`);
      if (!response.ok) return;
      const json = await response.json();
      const name = fileName.replace(".json", "");
      const texEnvs = json.m_SavedProperties?.m_TexEnvs ?? {};
      const mainTex = texEnvs._MainTex?.m_Texture?.Name;
      const normalTex = texEnvs._NormalMap?.m_Texture?.Name;
      const lightMap = texEnvs._LightMap?.m_Texture?.Name;
      const warmRamp = texEnvs._DiffuseRampMultiTex?.m_Texture?.Name;
      const coolRamp = texEnvs._DiffuseCoolRampMultiTex?.m_Texture?.Name;
      const matCap = texEnvs._MatCapTex?.m_Texture?.Name;
      const matCapMask = texEnvs._MatCapMaskTex?.m_Texture?.Name;
      const keyName = materialKeyFromName(name);
      definitions.set(name, {
        name,
        key: keyName,
        color: swatches[keyName] ?? "#b9c1cc",
        mainMap: loadTextureByName(mainTex),
        normalMap: loadTextureByName(normalTex),
        lightMap: loadDataTextureByName(lightMap),
        warmRamp: loadDataTextureByName(warmRamp),
        coolRamp: loadDataTextureByName(coolRamp),
        matCap: loadDataTextureByName(matCap),
        matCapMask: loadDataTextureByName(matCapMask),
      });
    }),
  );
  return definitions;
}

function createRampShaderMaterial(definition, fallbackName) {
  const fallbackColor = new THREE.Color(swatches[definition?.key] ?? "#b9c1cc");
  const material = new THREE.ShaderMaterial({
    uniforms: {
      mainMap: { value: definition?.mainMap ?? null },
      lightMap: { value: definition?.lightMap ?? null },
      warmRamp: { value: definition?.warmRamp ?? null },
      coolRamp: { value: definition?.coolRamp ?? null },
      matCap: { value: definition?.matCap ?? whiteTexture },
      matCapMask: { value: definition?.matCapMask ?? whiteTexture },
      fallbackColor: { value: fallbackColor },
      lightDirection: { value: new THREE.Vector3(0.45, 0.8, 0.35).normalize() },
      rimColor: { value: new THREE.Color(0xdde8ff) },
      rimStrength: { value: definition?.key === "Hair" ? 0.18 : 0.14 },
      shadeLift: { value: definition?.key === "Hair" ? 0.52 : 0.66 },
      shadePower: { value: definition?.key === "Hair" ? 0.2 : 0.24 },
      isHair: { value: definition?.key === "Hair" ? 1.0 : 0.0 },
      matCapStrength: { value: definition?.matCap ? (definition?.key === "Hair" ? 0.0 : 0.34) : 0.0 },
      silkHair: { value: definition?.key === "Hair" ? 1.0 : 0.0 },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormalW;
      varying vec3 vViewDirW;
      varying vec3 vNormalV;

      void main() {
        vUv = uv;
        vec4 worldPosition = modelMatrix * vec4(position, 1.0);
        vNormalW = normalize(mat3(modelMatrix) * normal);
        vNormalV = normalize(normalMatrix * normal);
        vViewDirW = normalize(cameraPosition - worldPosition.xyz);
        gl_Position = projectionMatrix * viewMatrix * worldPosition;
      }
    `,
    fragmentShader: `
      uniform sampler2D mainMap;
      uniform sampler2D lightMap;
      uniform sampler2D warmRamp;
      uniform sampler2D coolRamp;
      uniform sampler2D matCap;
      uniform sampler2D matCapMask;
      uniform vec3 fallbackColor;
      uniform vec3 lightDirection;
      uniform vec3 rimColor;
      uniform float rimStrength;
      uniform float shadeLift;
      uniform float shadePower;
      uniform float matCapStrength;
      uniform float isHair;
      uniform float silkHair;

      varying vec2 vUv;
      varying vec3 vNormalW;
      varying vec3 vViewDirW;
      varying vec3 vNormalV;

      vec3 sampleRamp(sampler2D rampTex, float x) {
        return texture2D(rampTex, vec2(clamp(x, 0.02, 0.98), 0.5)).rgb;
      }

      void main() {
        vec4 baseSample = texture2D(mainMap, vUv);
        vec3 baseColor = mix(fallbackColor, baseSample.rgb, step(0.001, baseSample.a + baseSample.r + baseSample.g + baseSample.b));
        vec3 hairColor = pow(max(baseColor, vec3(0.0)), vec3(1.08)) * vec3(0.82, 0.81, 0.8);
        baseColor = mix(baseColor, hairColor, isHair);

        vec3 lm = texture2D(lightMap, vUv).rgb;
        float ndl = dot(normalize(vNormalW), normalize(lightDirection)) * 0.5 + 0.5;
        float rampX = clamp(ndl * 0.64 + lm.r * 0.34 + 0.08, 0.0, 1.0);

        vec3 warm = sampleRamp(warmRamp, rampX);
        vec3 cool = sampleRamp(coolRamp, rampX);
        vec3 rampColor = mix(cool, warm, 0.68);

        float regionBoost = mix(0.88, 1.04, lm.r);
        vec3 shaded = baseColor * (shadeLift + rampColor * shadePower) * regionBoost;
        float hairStrand = smoothstep(0.48, 0.92, texture2D(lightMap, vUv).g);
        float softStrand = smoothstep(0.22, 0.82, texture2D(lightMap, vUv + vec2(0.004, 0.0)).g);
        float strandMask = mix(hairStrand, softStrand, silkHair * 0.65);
        shaded = mix(shaded, shaded * 0.9, strandMask * isHair * mix(0.34, 0.12, silkHair));

        float rim = pow(1.0 - clamp(dot(normalize(vNormalW), normalize(vViewDirW)), 0.0, 1.0), 2.6);
        shaded += rimColor * rim * rimStrength;
        vec3 halfDir = normalize(normalize(vViewDirW) + normalize(vec3(-0.28, 0.72, 0.62)));
        float hairSpec = pow(max(dot(normalize(vNormalW), halfDir), 0.0), mix(18.0, 46.0, silkHair));
        float verticalBand = smoothstep(0.04, 0.48, vUv.y) * (1.0 - smoothstep(0.68, 0.96, vUv.y));
        float sideBand = 0.52 + 0.48 * smoothstep(0.0, 1.0, abs(vNormalV.x));
        float longSheen = pow(max(1.0 - abs(dot(normalize(vNormalV), vec3(0.0, 1.0, 0.0))), 0.0), 2.2);
        vec3 silkColor = vec3(0.54, 0.57, 0.64);
        shaded += silkColor * hairSpec * verticalBand * sideBand * isHair * mix(0.16, 0.38, silkHair);
        shaded += silkColor * longSheen * verticalBand * isHair * silkHair * 0.075;
        vec3 smoothedHair = mix(shaded, baseColor * 0.78 + vec3(0.055, 0.055, 0.06), 0.28);
        shaded = mix(shaded, smoothedHair, isHair * silkHair * 0.34);

        vec2 matCapUv = normalize(vNormalV).xy * 0.5 + 0.5;
        vec3 matCapColor = texture2D(matCap, matCapUv).rgb;
        float matCapAmount = texture2D(matCapMask, vUv).r * matCapStrength;
        shaded = mix(shaded, shaded * (matCapColor * 1.45 + 0.15), clamp(matCapAmount, 0.0, 1.0));

        gl_FragColor = vec4(shaded, 1.0);
      }
    `,
    side: THREE.DoubleSide,
  });
  material.name = fallbackName;
  material.wireframe = wireframe;
  return material;
}

function createMatCapShaderMaterial(definition, fallbackName) {
  const fallbackColor = new THREE.Color(swatches[definition?.key] ?? "#b9c1cc");
  const isGemstone = definition?.key === "Gemstone";
  const material = new THREE.ShaderMaterial({
    uniforms: {
      mainMap: { value: definition?.mainMap ?? whiteTexture },
      matCap: { value: definition?.matCap ?? whiteTexture },
      matCapMask: { value: definition?.matCapMask ?? whiteTexture },
      fallbackColor: { value: fallbackColor },
      lightDirection: { value: new THREE.Vector3(0.4, 0.78, 0.46).normalize() },
      matCapStrength: { value: isGemstone ? 0.72 : 0.46 },
      baseLift: { value: isGemstone ? 0.72 : 0.66 },
      specBoost: { value: isGemstone ? 1.9 : 1.42 },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormalW;
      varying vec3 vNormalV;

      void main() {
        vUv = uv;
        vNormalW = normalize(mat3(modelMatrix) * normal);
        vNormalV = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D mainMap;
      uniform sampler2D matCap;
      uniform sampler2D matCapMask;
      uniform vec3 fallbackColor;
      uniform vec3 lightDirection;
      uniform float matCapStrength;
      uniform float baseLift;
      uniform float specBoost;

      varying vec2 vUv;
      varying vec3 vNormalW;
      varying vec3 vNormalV;

      void main() {
        vec4 baseSample = texture2D(mainMap, vUv);
        vec3 baseColor = mix(fallbackColor, baseSample.rgb, step(0.001, baseSample.a + baseSample.r + baseSample.g + baseSample.b));
        float ndl = dot(normalize(vNormalW), normalize(lightDirection)) * 0.5 + 0.5;
        vec3 shaded = baseColor * (baseLift + ndl * 0.42);

        vec2 matCapUv = normalize(vNormalV).xy * 0.5 + 0.5;
        vec3 matCapColor = texture2D(matCap, matCapUv).rgb;
        float mask = texture2D(matCapMask, vUv).r;
        vec3 matCapResult = shaded * (matCapColor * specBoost + 0.12);
        shaded = mix(shaded, matCapResult, clamp(mask * matCapStrength, 0.0, 1.0));

        gl_FragColor = vec4(shaded, 1.0);
      }
    `,
    side: THREE.DoubleSide,
  });
  material.name = fallbackName;
  material.wireframe = wireframe;
  return material;
}

function createStockingsMaterial(definition, fallbackName) {
  const material = new THREE.MeshToonMaterial({
    color: 0xffffff,
    map: definition?.mainMap ?? null,
    gradientMap: toonGradient,
    side: THREE.DoubleSide,
  });
  material.name = fallbackName;
  material.wireframe = wireframe;
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <dithering_fragment>",
      `
        gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.105, 0.09, 0.085), 0.28);
        gl_FragColor.rgb = gl_FragColor.rgb * 1.18 + vec3(0.018, 0.014, 0.012);
        #include <dithering_fragment>
      `,
    );
  };
  return material;
}

function createEyeMaterial(definition, fallbackName) {
  const isSpecular = fallbackName.includes("EyeSpecular");
  const isEyeShadow = fallbackName.includes("EyeShadow");
  if (isEyeShadow) {
    const material = new THREE.MeshBasicMaterial({
      color: 0x2a1820,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    material.name = fallbackName;
    material.wireframe = wireframe;
    return material;
  }

  const material = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    map: definition?.mainMap ?? null,
    side: THREE.DoubleSide,
    transparent: isSpecular,
    opacity: isSpecular ? 0.12 : 1.0,
    depthWrite: !isSpecular,
  });
  material.name = fallbackName;
  material.wireframe = wireframe;
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <dithering_fragment>",
      `
        vec3 eyeTint = vec3(0.82, 0.96, 1.08);
        gl_FragColor.rgb = pow(max(gl_FragColor.rgb, vec3(0.0)), vec3(0.96)) * eyeTint;
        gl_FragColor.rgb = min(gl_FragColor.rgb, vec3(0.72, 0.86, 0.95));
        #include <dithering_fragment>
      `,
    );
  };
  return material;
}

function createFaceMaterial(definition, fallbackName) {
  const material = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    map: definition?.mainMap ?? null,
    side: THREE.DoubleSide,
  });
  material.name = fallbackName;
  material.wireframe = wireframe;
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <dithering_fragment>",
      `
        float luma = dot(gl_FragColor.rgb, vec3(0.299, 0.587, 0.114));
        float coolBright = smoothstep(0.54, 0.82, luma) *
          smoothstep(-0.02, 0.08, gl_FragColor.b - gl_FragColor.r) *
          smoothstep(-0.05, 0.06, gl_FragColor.g - gl_FragColor.r);
        gl_FragColor.rgb = mix(gl_FragColor.rgb, gl_FragColor.rgb * vec3(0.62, 0.70, 0.78), coolBright * 0.58);
        vec3 skinTint = vec3(1.0, 0.88, 0.84);
        gl_FragColor.rgb = gl_FragColor.rgb * skinTint;
        gl_FragColor.rgb = gl_FragColor.rgb * 0.78 + vec3(0.055, 0.038, 0.035);
        gl_FragColor.rgb = pow(max(gl_FragColor.rgb, vec3(0.0)), vec3(1.08));
        #include <dithering_fragment>
      `,
    );
  };
  return material;
}

function createPreviewMaterial(definition, fallbackName) {
  const keyName = definition?.key ?? materialKeyFromName(fallbackName);
  if (keyName === "EyeSpecular" || fallbackName.includes("EyeShadow")) {
    return createEyeMaterial(definition, fallbackName);
  }

  if (keyName === "Face") {
    return createFaceMaterial(definition, fallbackName);
  }

  if (keyName === "Stockings") {
    return createStockingsMaterial(definition, fallbackName);
  }

  const canUseMatCap = definition?.mainMap && definition?.matCap && (keyName === "Metal" || keyName === "Gemstone");
  if (canUseMatCap) {
    return createMatCapShaderMaterial(definition, fallbackName);
  }

  const canUseRamp =
    definition?.mainMap &&
    definition?.lightMap &&
    definition?.warmRamp &&
    definition?.coolRamp &&
    (keyName === "Body" || keyName === "Hair" || keyName === "Weapon");
  if (canUseRamp) {
    return createRampShaderMaterial(definition, fallbackName);
  }

  const materialParams = {
    color: definition?.mainMap ? 0xffffff : new THREE.Color(swatches[keyName] ?? "#b9c1cc"),
    map: definition?.mainMap ?? null,
    side: THREE.DoubleSide,
  };
  const material =
    keyName === "Face" || keyName === "EyeSpecular"
      ? new THREE.MeshBasicMaterial(materialParams)
      : new THREE.MeshToonMaterial({
          ...materialParams,
          normalMap: definition?.normalMap ?? null,
          gradientMap: toonGradient,
        });
  material.name = fallbackName;
  material.wireframe = wireframe;
  return material;
}

function replaceMaterials(object, definitions) {
  object.traverse((child) => {
    if (!child.isMesh && !child.isSkinnedMesh) return;
    child.castShadow = true;
    child.receiveShadow = true;

    const sourceMaterials = Array.isArray(child.material) ? child.material : [child.material];
    if (child.name.includes("Face_Mask") || sourceMaterials.some((material) => material?.name?.includes("FaceMask"))) {
      child.visible = false;
      return;
    }
    if (child.geometry?.attributes?.position && !child.name.includes("Weapon")) {
      child.geometry.computeVertexNormals();
    }
    const converted = sourceMaterials.map((material) => {
      const sourceName = normalizeMaterialName(material?.name || child.name);
      const exact = definitions.get(sourceName);
      const loose = [...definitions.values()].find((definition) => sourceName.includes(definition.key));
      const previewMaterial = createPreviewMaterial(exact ?? loose, sourceName);
      if (sourceName.includes("Hair")) {
        originalHairMaps.set(previewMaterial.uuid, previewMaterial.map);
      }
      return previewMaterial;
    });
    child.material = Array.isArray(child.material) ? converted : converted[0];
  });
}

function updateOutlineSelection() {
  if (!modelRoot || !outlineEnabled) {
    outlinePass.selectedObjects = [];
    return;
  }
  const outlineObjects = [];
  modelRoot.traverse((child) => {
    if ((child.isMesh || child.isSkinnedMesh) && child.visible) {
      outlineObjects.push(child);
    }
  });
  outlinePass.selectedObjects = outlineObjects;
}

function collectSceneStats(object) {
  const materialNames = new Set();
  const bones = new Set();
  let meshCount = 0;
  let triangles = 0;

  object.traverse((child) => {
    if (child.isBone) bones.add(child.uuid);
    if (!child.isMesh && !child.isSkinnedMesh) return;
    meshCount += 1;
    const geometry = child.geometry;
    if (geometry.index) {
      triangles += geometry.index.count / 3;
    } else if (geometry.attributes.position) {
      triangles += geometry.attributes.position.count / 3;
    }
    const materials = Array.isArray(child.material) ? child.material : [child.material];
    for (const material of materials) materialNames.add(material.name);
  });

  return {
    meshes: meshCount,
    materials: materialNames.size,
    triangles: Math.round(triangles),
    bones: bones.size,
    materialNames: [...materialNames].sort(),
  };
}

function updateStats(stats) {
  const values = [stats.meshes, stats.materials, stats.triangles.toLocaleString(), stats.bones];
  statsEl.querySelectorAll("dd").forEach((node, index) => {
    node.textContent = values[index];
  });

  materialListEl.innerHTML = "";
  for (const name of stats.materialNames) {
    const keyName = materialKeyFromName(name);
    const row = document.createElement("div");
    row.className = "material-row";
    row.innerHTML = `
      <span class="swatch" style="background:${swatches[keyName] ?? "#b9c1cc"}"></span>
      <span class="material-name" title="${name}">${name}</span>
    `;
    materialListEl.append(row);
  }
}

function frameObject(object) {
  const box = new THREE.Box3().setFromObject(object);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const maxSize = Math.max(size.x, size.y, size.z);
  const scale = maxSize > 0 ? 2.25 / maxSize : 1;

  object.scale.setScalar(scale);
  object.updateMatrixWorld(true);

  const scaledBox = new THREE.Box3().setFromObject(object);
  const scaledSize = scaledBox.getSize(new THREE.Vector3());
  const scaledCenter = scaledBox.getCenter(new THREE.Vector3());
  object.position.sub(scaledCenter);
  object.position.y += scaledSize.y / 2;
  object.updateMatrixWorld(true);

  const finalBox = new THREE.Box3().setFromObject(object);
  const finalSize = finalBox.getSize(new THREE.Vector3());
  const finalCenter = finalBox.getCenter(new THREE.Vector3());
  const distance = Math.max(finalSize.x, finalSize.y, finalSize.z) * 1.85;
  modelFrame = { center: finalCenter.clone(), size: finalSize.clone(), distance };

  controls.target.copy(finalCenter);
  camera.position.set(finalCenter.x, finalCenter.y + finalSize.y * 0.2, finalCenter.z + distance);
  camera.near = Math.max(distance / 100, 0.01);
  camera.far = distance * 120;
  camera.updateProjectionMatrix();
  controls.update();

  ground.scale.setScalar(Math.max(finalSize.x, finalSize.z) * 0.58);
  ground.position.y = finalBox.min.y + 0.002;
}

function applyCameraPreset(name) {
  if (!modelFrame) return;
  const { center, size, distance } = modelFrame;
  const full = Math.max(size.x, size.y, size.z);
  const presets = {
    full: {
      target: center.clone(),
      position: new THREE.Vector3(center.x, center.y + size.y * 0.2, center.z + distance),
      fov: 35,
    },
    portrait: {
      target: center.clone().add(new THREE.Vector3(0, size.y * 0.24, 0)),
      position: new THREE.Vector3(center.x, center.y + size.y * 0.34, center.z + full * 0.92),
      fov: 28,
    },
    back: {
      target: center.clone().add(new THREE.Vector3(0, size.y * 0.1, 0)),
      position: new THREE.Vector3(center.x, center.y + size.y * 0.18, center.z - distance * 0.86),
      fov: 35,
    },
    detail: {
      target: center.clone().add(new THREE.Vector3(0, size.y * 0.34, 0)),
      position: new THREE.Vector3(center.x + full * 0.18, center.y + size.y * 0.42, center.z + full * 0.58),
      fov: 24,
    },
  };
  const preset = presets[name] ?? presets.full;
  camera.position.copy(preset.position);
  camera.fov = preset.fov;
  camera.updateProjectionMatrix();
  controls.target.copy(preset.target);
  controls.update();
  setActiveButton("#camera-presets", name, "camera");
}

function applyHairVariant(name) {
  if (!modelRoot) return;
  const textureFile = hairVariants[name];
  const texture =
    textureFile == null
      ? null
      : textureLoader.load(`/${textureFile}`, (loaded) => {
          loaded.colorSpace = THREE.SRGBColorSpace;
          loaded.flipY = true;
        });

  modelRoot.traverse((child) => {
    if (!child.material) return;
    const materials = Array.isArray(child.material) ? child.material : [child.material];
    for (const material of materials) {
      if (!material.name.includes("Hair")) continue;
      material.map = textureFile == null ? originalHairMaps.get(material.uuid) ?? materialDefinitions.get("TohsakaRin_00_Mat_Hair")?.mainMap : texture;
      material.needsUpdate = true;
    }
  });
}

function applySilkHair() {
  if (!modelRoot) return;
  modelRoot.traverse((child) => {
    if (!child.material) return;
    const materials = Array.isArray(child.material) ? child.material : [child.material];
    for (const material of materials) {
      if (!material.name.includes("Hair") || !material.uniforms?.silkHair) continue;
      material.uniforms.silkHair.value = silkHairEnabled ? 1.0 : 0.0;
    }
  });
}

async function loadModel() {
  materialDefinitions = await loadMaterialDefinitions();
  const loader = new FBXLoader();
  loader.load(
    "/Art_TohsakaRin_00.fbx",
    (object) => {
      modelRoot = object;
      modelRoot.rotation.x = -Math.PI / 2;
      replaceMaterials(modelRoot, materialDefinitions);
      scene.add(modelRoot);
      updateOutlineSelection();
      frameObject(modelRoot);
      applyCameraPreset("full");
      applyHairVariant(document.querySelector("#hair-variant").value);
      const stats = collectSceneStats(modelRoot);
      updateStats(stats);
      setStatus("Loaded.");
      window.__previewReady = true;
      window.__previewStats = stats;
    },
    (event) => {
      if (event.total > 0) {
        setStatus(`Loading FBX... ${Math.round((event.loaded / event.total) * 100)}%`);
      }
    },
    (error) => {
      console.error(error);
      setStatus("Failed to load FBX. See console for details.");
      window.__previewError = String(error);
    },
  );
}

function resize() {
  const { clientWidth, clientHeight } = canvas.parentElement;
  renderer.setSize(clientWidth, clientHeight, false);
  composer.setSize(clientWidth, clientHeight);
  outlinePass.resolution.set(clientWidth, clientHeight);
  camera.aspect = clientWidth / clientHeight;
  camera.updateProjectionMatrix();
}

function applyWireframe() {
  if (!modelRoot) return;
  modelRoot.traverse((child) => {
    if (!child.material) return;
    const materials = Array.isArray(child.material) ? child.material : [child.material];
    for (const material of materials) {
      material.wireframe = wireframe;
    }
  });
}

document.querySelector("#reset-view").addEventListener("click", () => {
  if (modelRoot) frameObject(modelRoot);
});

document.querySelector("#toggle-wireframe").addEventListener("click", () => {
  wireframe = !wireframe;
  applyWireframe();
});

document.querySelector("#toggle-rotate").addEventListener("click", () => {
  controls.autoRotate = !controls.autoRotate;
});

document.querySelector("#lighting-presets").addEventListener("click", (event) => {
  const button = event.target.closest("button[data-lighting]");
  if (!button) return;
  applyLightingPreset(button.dataset.lighting);
});

document.querySelector("#camera-presets").addEventListener("click", (event) => {
  const button = event.target.closest("button[data-camera]");
  if (!button) return;
  applyCameraPreset(button.dataset.camera);
});

document.querySelector("#hair-variant").addEventListener("change", (event) => {
  applyHairVariant(event.target.value);
});

document.querySelector("#toggle-bloom").addEventListener("change", (event) => {
  postEnabled = event.target.checked;
  const activeLighting = document.querySelector("#lighting-presets button.active")?.dataset.lighting ?? "studio";
  applyLightingPreset(activeLighting);
});

document.querySelector("#toggle-outline").addEventListener("change", (event) => {
  outlineEnabled = event.target.checked;
  updateOutlineSelection();
});

document.querySelector("#toggle-silk-hair").addEventListener("change", (event) => {
  silkHairEnabled = event.target.checked;
  applySilkHair();
});

window.addEventListener("resize", resize);
resize();
applyLightingPreset("studio");
setActiveButton("#camera-presets", "full", "camera");
loadModel();

function animate() {
  requestAnimationFrame(animate);
  controls.update();
  composer.render();
}

animate();
