import { Exercise, Vec, matrices } from './exercise';
import { Area, Camera } from './orbit';

/** Colours of the parts, in the order of COLOR in the script; the shorts take the accent colour. */
const PALETTE = ['#e0a478', '', '', '#282e38', '#f0f2f5', '#2c201a', '#8a5f45', '#f5f5f5', '#1e1612', '#c4786a'];

const manVertex = (bones: number) => `
attribute vec3 position;
attribute vec2 bones;
attribute vec3 normal;
attribute float weight;
attribute vec3 look; // colour, muscle, light
uniform mat4 pose[${bones}];
uniform vec3 palette[${PALETTE.length}];
uniform mat4 camera;
uniform vec2 slant; // how far a centimetre of height throws the shadow
uniform float shadow, effort;
varying vec3 vPlace, vNormal, vColor;
varying float vLight;
void main() {
  mat4 m = pose[int(bones.x + 0.5)] * (1.0 - weight) + pose[int(bones.y + 0.5)] * weight;
  vec3 p = (m * vec4(position * 0.01, 1.0)).xyz;
  if (shadow > 0.0) p = vec3(p.x - slant.x * p.y, -0.1, p.z - slant.y * p.y);
  vPlace = p;
  vNormal = (m * vec4(normal, 0.0)).xyz;
  vColor = mix(palette[int(look.x + 0.5)], vec3(0.75, 0.012, 0.025), look.y / 255.0 * effort);
  vLight = look.z / 255.0;
  gl_Position = camera * vec4(p, 1.0);
}`;

const MAN_FRAGMENT = `
precision highp float;
varying vec3 vPlace, vNormal, vColor;
varying float vLight;
uniform vec3 eye;
uniform float shadow;
void main() {
  if (shadow > 0.0) {
    gl_FragColor = vec4(0.0, 0.0, 0.0, shadow);
    return;
  }
  vec3 n = normalize(vNormal);
  vec3 near = normalize(eye - vPlace);
  vec3 light = normalize(vec3(0.42, 0.76, 0.5));
  float open = 0.25 + 0.75 * vLight;
  float shine = pow(max(dot(n, normalize(light + near)), 0.0), 28.0) * 0.07;
  float rim = pow(1.0 - max(dot(n, near), 0.0), 3.0) * 0.1;
  vec3 color = vColor * open * (0.42 + 0.16 * n.y + 0.85 * max(dot(n, light), 0.0)) + (shine + rim) * open;
  gl_FragColor = vec4(pow(color, vec3(1.0 / 2.2)), 1.0);
}`;

/** The mat and the line, all in the accent colour. */
const THING_VERTEX = `
attribute vec3 position;
attribute float alpha;
uniform mat4 camera, place;
varying float vAlpha;
void main() {
  vAlpha = alpha;
  gl_Position = camera * place * vec4(position, 1.0);
}`;

const THING_FRAGMENT = `
precision highp float;
varying float vAlpha;
uniform vec3 color;
void main() {
  gl_FragColor = vec4(color * vAlpha, vAlpha);
}`;

const IDENTITY = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
/** The shadow is laid down this many times, every time a little aside: the higher its owner, the softer its edge. */
const SHADOWS = 4;
const SOFTNESS = 0.05;

export interface Scene {
  camera: Camera;
  /** The part of the screen it may draw on. */
  clip: Area;
  /** Small enough for the shadow to do without a soft edge, which costs the most. */
  small?: boolean;
}

/** Draws the man of an exercise on his mat, in 3D, on a WebGL canvas. Areas are in pixels of the canvas. */
export class ManRenderer {
  private pose?: Float32Array;

  private constructor(
    private readonly exercise: Exercise,
    private readonly gl: WebGL2RenderingContext,
    private readonly man: Program,
    private readonly things: Program,
    private readonly indices: number,
    private readonly matCorners: number,
    private readonly lineCorners: number,
  ) {}

  static context(canvas: HTMLCanvasElement): WebGL2RenderingContext | null {
    return canvas.getContext('webgl2', { antialias: true, stencil: true });
  }

  /** The model is built by scripts/exercise-models.mts, which describes the format. */
  static async load(exercise: Exercise, gl: WebGL2RenderingContext): Promise<ManRenderer> {
    const res = await fetch(new URL(exercise.model, document.baseURI));
    if (!res.ok) throw new Error(`${exercise.model}: ${res.status}`);
    const file = await res.arrayBuffer();
    const [vertices, indices] = new Uint32Array(file, 0, 2);

    const man = new Program(gl, manVertex(exercise.frames(0).length), MAN_FRAGMENT);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Uint8Array(file, 8, vertices * 16), gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint8Array(file, 8 + vertices * 16, indices * 2), gl.STATIC_DRAW);
    man.attribute('position', 3, gl.SHORT, false, 16, 0);
    man.attribute('bones', 2, gl.UNSIGNED_BYTE, false, 16, 6);
    man.attribute('normal', 3, gl.BYTE, true, 16, 8);
    man.attribute('weight', 1, gl.UNSIGNED_BYTE, true, 16, 11);
    man.attribute('look', 3, gl.UNSIGNED_BYTE, false, 16, 12);

    const things = new Program(gl, THING_VERTEX, THING_FRAGMENT);
    const mat = matShape(exercise.mat);
    const line = exercise.line ? lineShape(exercise.line) : [];
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([...mat, ...line]), gl.STATIC_DRAW);
    things.attribute('position', 3, gl.FLOAT, false, 16, 0);
    things.attribute('alpha', 1, gl.FLOAT, false, 16, 12);

    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.SCISSOR_TEST);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.stencilOp(gl.KEEP, gl.KEEP, gl.REPLACE);
    return new ManRenderer(exercise, gl, man, things, indices, mat.length / 4, line.length / 4);
  }

  /** The man at `depth`, in every scene; a later one covers those before it. */
  render(scenes: Scene[], depth: number, accent: string): void {
    const { gl, man, things, exercise } = this;
    const { width, height } = gl.canvas;
    gl.viewport(0, 0, width, height);
    gl.scissor(0, 0, width, height);
    gl.clear(gl.COLOR_BUFFER_BIT);

    man.use();
    this.pose = matrices(exercise, depth, this.pose);
    gl.uniformMatrix4fv(man.at('pose'), false, this.pose);
    gl.uniform1f(man.at('effort'), exercise.hold ? 0.6 + 0.25 * depth : 0.25 + 0.6 * depth);
    const shorts = rgb(accent).map((c) => c ** 2.2);
    const band = shorts.map((c) => c * 0.35);
    gl.uniform3fv(
      man.at('palette'),
      PALETTE.flatMap((c, i) => (i === 1 ? shorts : i === 2 ? band : rgb(c).map((v) => v ** 2.2))),
    );
    const { o, x, y, z } = exercise.frames(depth)[1];
    const body = [...x, 0, ...y, 0, ...z, 0, ...o, 1];

    scenes.forEach(({ camera, clip, small }) => {
      gl.scissor(
        Math.round(clip.left),
        Math.round(height - clip.top - clip.height),
        Math.round(clip.width),
        Math.round(clip.height),
      );
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT);

      things.use();
      gl.uniformMatrix4fv(things.at('camera'), false, camera.matrix);
      gl.uniformMatrix4fv(things.at('place'), false, IDENTITY);
      gl.uniform3fv(things.at('color'), rgb(accent));
      gl.enable(gl.BLEND);
      gl.drawArrays(gl.TRIANGLES, 0, this.matCorners);

      man.use();
      gl.uniformMatrix4fv(man.at('camera'), false, camera.matrix);
      gl.uniform3fv(man.at('eye'), camera.eye);
      this.shadow(small ? 1 : SHADOWS);
      gl.disable(gl.BLEND);
      gl.enable(gl.CULL_FACE);
      gl.uniform1f(man.at('shadow'), 0);
      gl.drawElements(gl.TRIANGLES, this.indices, gl.UNSIGNED_SHORT, 0);
      gl.disable(gl.CULL_FACE);

      things.use();
      gl.uniformMatrix4fv(things.at('place'), false, body);
      gl.drawArrays(gl.TRIANGLES, this.matCorners, this.lineCorners);
    });
  }

  /** The man pressed flat onto the mat; the stencil keeps his parts from darkening it twice. */
  private shadow(times: number): void {
    const { gl, man } = this;
    const [back, aside] = this.exercise.shadow;
    gl.uniform1f(man.at('shadow'), 0.3 / times);
    gl.enable(gl.STENCIL_TEST);
    gl.depthMask(false);
    for (let i = 0; i < times; i++) {
      const a = (2 * Math.PI * i) / times;
      const soft = times > 1 ? SOFTNESS : 0;
      gl.stencilFunc(gl.NOTEQUAL, i + 1, 255);
      gl.uniform2f(man.at('slant'), back + soft * Math.cos(a), aside + soft * Math.sin(a));
      gl.drawElements(gl.TRIANGLES, this.indices, gl.UNSIGNED_SHORT, 0);
    }
    gl.depthMask(true);
    gl.disable(gl.STENCIL_TEST);
  }
}

/** A linked program with its attributes and uniforms. */
class Program {
  private readonly program: WebGLProgram;
  private readonly attributes: WebGLVertexArrayObject;
  private readonly uniforms = new Map<string, WebGLUniformLocation | null>();

  /** Its attributes are then taken from the buffers that are bound. */
  constructor(
    private readonly gl: WebGL2RenderingContext,
    vertex: string,
    fragment: string,
  ) {
    this.program = gl.createProgram();
    this.attributes = gl.createVertexArray();
    for (const [type, source] of [
      [gl.VERTEX_SHADER, vertex],
      [gl.FRAGMENT_SHADER, fragment],
    ] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(this.program, shader);
    }
    gl.linkProgram(this.program);
    if (!gl.getProgramParameter(this.program, gl.LINK_STATUS)) {
      throw new Error(gl.getProgramInfoLog(this.program) || 'shaders');
    }
    this.use();
  }

  use(): void {
    this.gl.useProgram(this.program);
    this.gl.bindVertexArray(this.attributes);
  }

  attribute(name: string, size: number, type: number, normalized: boolean, stride: number, offset: number): void {
    const at = this.gl.getAttribLocation(this.program, name);
    this.gl.enableVertexAttribArray(at);
    this.gl.vertexAttribPointer(at, size, type, normalized, stride, offset);
  }

  at(name: string): WebGLUniformLocation | null {
    if (!this.uniforms.has(name)) this.uniforms.set(name, this.gl.getUniformLocation(this.program, name));
    return this.uniforms.get(name)!;
  }
}

/** Triangles of a slab with round corners: x, y, z and alpha of every corner. */
function matShape({ back, front, side }: Exercise['mat']): number[] {
  const RADIUS = 5;
  const STEPS = 6;
  const edge: [number, number][] = [];
  for (let i = 0; i < 4 * (STEPS + 1); i++) {
    const quarter = Math.floor(i / (STEPS + 1));
    const a = ((quarter + (i % (STEPS + 1)) / STEPS) * Math.PI) / 2;
    edge.push([
      (quarter === 0 || quarter === 3 ? front - RADIUS : back + RADIUS) + RADIUS * Math.cos(a),
      (quarter < 2 ? side - RADIUS : RADIUS - side) + RADIUS * Math.sin(a),
    ]);
  }
  const [top, bottom] = [-0.3, -2.5];
  const next = (i: number) => edge[(i + 1) % edge.length];
  // The top goes first: it hides the far sides, which would otherwise show through it.
  const face = edge.flatMap(([x, z], i) => {
    const [x2, z2] = next(i);
    return [(back + front) / 2, top, 0, 0.2, x, top, z, 0.2, x2, top, z2, 0.2];
  });
  const sides = edge.flatMap(([x, z], i) => {
    const [x2, z2] = next(i);
    const [a, b, c, d] = [
      [x, top, z, 0.5],
      [x2, top, z2, 0.5],
      [x, bottom, z, 0.5],
      [x2, bottom, z2, 0.5],
    ];
    return [...a, ...b, ...c, ...b, ...d, ...c];
  });
  return [...face, ...sides];
}

/** The dashes of the line, as thin rods along the body. */
function lineShape({ from, to, behind }: NonNullable<Exercise['line']>): number[] {
  const DASH = 5;
  const SIDES = 6;
  const out: number[] = [];
  const at = (x: number, i: number) => {
    const a = (2 * Math.PI * i) / SIDES;
    return [x, behind + 0.5 * Math.cos(a), 0.5 * Math.sin(a), 1];
  };
  for (let x = from; x < to; x += DASH + 4) {
    const end = Math.min(to, x + DASH);
    for (let i = 0; i < SIDES; i++) {
      out.push(...at(x, i), ...at(end, i), ...at(x, i + 1), ...at(end, i), ...at(end, i + 1), ...at(x, i + 1));
    }
  }
  return out;
}

/** #rrggbb as three numbers up to 1. */
function rgb(hex: string): Vec {
  const n = parseInt(/^#[0-9a-f]{6}$/i.test(hex) ? hex.slice(1) : '1d9bf0', 16);
  return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}
