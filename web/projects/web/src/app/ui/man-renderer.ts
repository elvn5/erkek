import { Exercise, Projection, matrices } from './exercise';
import { PlacedView } from './exercise-views';

/** Colours of the parts, in the order of COLOR in the script; the shorts take the accent colour. */
const PALETTE = ['#e0a478', '', '', '#282e38', '#f0f2f5', '#2c201a', '#8a5f45', '#f5f5f5', '#1e1612', '#c4786a'];

/** The axes of a view in the space of the model: to the right, up, and towards the viewer. */
const AXES: Record<Projection, number[]> = {
  side: [1, 0, 0, 0, 1, 0, 0, 0, 1],
  front: [0, 0, -1, 0, 1, 0, 1, 0, 0],
  top: [1, 0, 0, 0, 0, -1, 0, 1, 0],
};

const vertexShader = (bones: number) => `
attribute vec3 position;
attribute vec2 bones;
attribute vec3 normal;
attribute float weight;
attribute vec3 look; // colour, muscle, light
uniform mat4 pose[${bones}];
uniform vec3 palette[${PALETTE.length}];
uniform vec3 right, up, near;
uniform vec4 place; // centimetres to clip space: scale and offset
uniform vec2 slant; // how far a centimetre of height throws the shadow
uniform float shadow, effort;
varying vec3 vNormal, vColor;
varying float vLight;
void main() {
  mat4 m = pose[int(bones.x + 0.5)] * (1.0 - weight) + pose[int(bones.y + 0.5)] * weight;
  vec3 p = (m * vec4(position * 0.01, 1.0)).xyz;
  p = mix(p, vec3(p.xz - slant * p.y, 0.0).xzy, shadow);
  vNormal = (m * vec4(normal, 0.0)).xyz;
  vColor = mix(palette[int(look.x + 0.5)], vec3(0.75, 0.012, 0.025), look.y / 255.0 * effort);
  vLight = look.z / 255.0;
  gl_Position = vec4(dot(p, right) * place.x + place.z, dot(p, up) * place.y + place.w, -dot(p, near) / 300.0, 1.0);
}`;

const FRAGMENT = `
precision highp float;
varying vec3 vNormal, vColor;
varying float vLight;
uniform vec3 near;
uniform float shadow;
void main() {
  if (shadow > 0.5) {
    gl_FragColor = vec4(0.0, 0.0, 0.0, 0.22);
    return;
  }
  vec3 n = normalize(vNormal);
  vec3 light = normalize(vec3(0.42, 0.76, 0.5));
  float open = 0.25 + 0.75 * vLight;
  float shine = pow(max(dot(n, normalize(light + near)), 0.0), 28.0) * 0.07;
  float rim = pow(1.0 - max(dot(n, near), 0.0), 3.0) * 0.1;
  vec3 color = vColor * open * (0.42 + 0.16 * n.y + 0.85 * max(dot(n, light), 0.0)) + (shine + rim) * open;
  gl_FragColor = vec4(pow(color, vec3(1.0 / 2.2)), 1.0);
}`;

/** Draws the man of an exercise with WebGL on a canvas of its own. */
export class ManRenderer {
  private pose?: Float32Array;
  private readonly uniforms = new Map<string, WebGLUniformLocation | null>();

  private constructor(
    private readonly exercise: Exercise,
    private readonly canvas: HTMLCanvasElement,
    private readonly gl: WebGLRenderingContext,
    private readonly program: WebGLProgram,
    private readonly indices: number,
  ) {}

  /** The model is built by scripts/exercise-models.mts, which describes the format. */
  static async load(exercise: Exercise): Promise<ManRenderer> {
    const res = await fetch(new URL(exercise.model, document.baseURI));
    if (!res.ok) throw new Error(`${exercise.model}: ${res.status}`);
    const file = await res.arrayBuffer();
    const [vertices, indices] = new Uint32Array(file, 0, 2);

    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl', { antialias: true });
    if (!gl) throw new Error('no WebGL');
    const program = gl.createProgram();
    for (const [type, source] of [
      [gl.VERTEX_SHADER, vertexShader(exercise.frames(0).length)],
      [gl.FRAGMENT_SHADER, FRAGMENT],
    ] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) ?? 'shaders');
    gl.useProgram(program);

    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Uint8Array(file, 8, vertices * 16), gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint8Array(file, 8 + vertices * 16, indices * 2), gl.STATIC_DRAW);
    const attribute = (name: string, size: number, type: number, normalized: boolean, offset: number) => {
      const at = gl.getAttribLocation(program, name);
      gl.enableVertexAttribArray(at);
      gl.vertexAttribPointer(at, size, type, normalized, 16, offset);
    };
    attribute('position', 3, gl.SHORT, false, 0);
    attribute('bones', 2, gl.UNSIGNED_BYTE, false, 6);
    attribute('normal', 3, gl.BYTE, true, 8);
    attribute('weight', 1, gl.UNSIGNED_BYTE, true, 11);
    attribute('look', 3, gl.UNSIGNED_BYTE, false, 12);
    gl.enable(gl.CULL_FACE);
    gl.enable(gl.DEPTH_TEST);
    return new ManRenderer(exercise, canvas, gl, program, indices);
  }

  /** The man at `depth` in every view. Sizes are in pixels of the screen, `views` in CSS pixels. */
  render(
    width: number,
    height: number,
    dpr: number,
    scale: number,
    views: PlacedView[],
    depth: number,
    accent: string,
  ): HTMLCanvasElement {
    const { gl, canvas } = this;
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    gl.viewport(0, 0, width, height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    this.pose = matrices(this.exercise, depth, this.pose);
    gl.uniformMatrix4fv(this.at('pose'), false, this.pose);
    gl.uniform2fv(this.at('slant'), this.exercise.shadow);
    gl.uniform1f(this.at('effort'), this.exercise.hold ? 0.6 + 0.25 * depth : 0.25 + 0.6 * depth);
    const shorts = linear(accent);
    const band = shorts.map((c) => c * 0.35);
    gl.uniform3fv(
      this.at('palette'),
      PALETTE.flatMap((c, i) => (i === 1 ? shorts : i === 2 ? band : linear(c))),
    );

    const sx = (2 * scale * dpr) / width;
    const sy = (2 * scale * dpr) / height;
    for (const { projection, box, x, y } of views) {
      const [right, up, near] = [0, 3, 6].map((i) => AXES[projection].slice(i, i + 3));
      gl.uniform3fv(this.at('right'), right);
      gl.uniform3fv(this.at('up'), up);
      gl.uniform3fv(this.at('near'), near);
      gl.uniform4f(
        this.at('place'),
        sx,
        sy,
        (2 * x * dpr) / width - 1 - box.left * sx,
        1 - (2 * y * dpr) / height - box.top * sy,
      );
      // Only the floor seen from above can carry a shadow. All of it lies at one height, so it never doubles.
      if (projection === 'top') this.triangles(1);
      this.triangles(0);
    }
    return canvas;
  }

  dispose(): void {
    this.gl.getExtension('WEBGL_lose_context')?.loseContext();
  }

  private triangles(shadow: 0 | 1): void {
    const { gl } = this;
    gl.uniform1f(this.at('shadow'), shadow);
    gl.drawElements(gl.TRIANGLES, this.indices, gl.UNSIGNED_SHORT, 0);
  }

  private at(name: string): WebGLUniformLocation | null {
    if (!this.uniforms.has(name)) this.uniforms.set(name, this.gl.getUniformLocation(this.program, name));
    return this.uniforms.get(name)!;
  }
}

/** #rrggbb as linear light. */
function linear(hex: string): number[] {
  const n = parseInt(/^#[0-9a-f]{6}$/i.test(hex) ? hex.slice(1) : '1d9bf0', 16);
  return [n >> 16, (n >> 8) & 255, n & 255].map((c) => (c / 255) ** 2.2);
}
