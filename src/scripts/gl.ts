/** A small WebGL 2 line-and-face renderer. No library. */
import type { Basis, Vec3 } from "../../lib/view";

export type Rgba = readonly [number, number, number, number];

export interface Frame {
  readonly basis: Basis;
  readonly target: Vec3;
  /** Device pixels per metre. */
  readonly scale: number;
  /** Where the target lands, device pixels from the top left. */
  readonly origin: readonly [number, number];
  /** Hide anything above this height, or behind this line (drawing y). */
  readonly cutZ: number;
  readonly cutY: number;
  readonly ink: Rgba;
  readonly shadow: Rgba;
}

const common = `#version 300 es
precision highp float;
uniform vec3 uRight, uUp, uInto, uTarget;
uniform vec2 uOrigin, uSize;
uniform float uScale;
vec4 project(vec3 p) {
  vec3 q = p - uTarget;
  vec2 px = uOrigin + uScale * vec2(dot(q, uRight), -dot(q, uUp));
  return vec4(px.x / uSize.x * 2.0 - 1.0, 1.0 - px.y / uSize.y * 2.0, dot(q, uInto) / 120.0, 1.0);
}`;

const faceVertex = `${common}
layout(location=0) in vec3 aPos;
layout(location=1) in vec4 aColor;
uniform float uShadow;
out vec4 vColor; out vec3 vPos;
void main() {
  vPos = aPos;
  vec3 p = aPos;
  if (uShadow > 0.5) p = vec3(aPos.x + aPos.z * 0.62, aPos.y + aPos.z * 0.36, 0.0);
  vColor = aColor;
  gl_Position = project(p);
}`;

const faceFragment = `#version 300 es
precision highp float;
in vec4 vColor; in vec3 vPos;
uniform float uCutZ, uCutY, uShadow;
uniform vec4 uInk, uShadowColor;
out vec4 color;
void main() {
  if (vPos.z > uCutZ || vPos.y > uCutY) discard;
  // Looking into a cut member: fill it solid, as a drafter would.
  color = uShadow > 0.5 ? uShadowColor : (gl_FrontFacing || uInk.a == 0.0 ? vColor : vec4(uInk.rgb, vColor.a));
  color.rgb *= color.a;
}`;

const lineVertex = `${common}
layout(location=0) in vec2 aCorner;
layout(location=1) in vec3 aFrom;
layout(location=2) in vec3 aTo;
layout(location=3) in vec4 aColor;
layout(location=4) in vec2 aStyle;
out vec4 vColor; out vec3 vPos; out float vAlong; out float vDash;
void main() {
  vec4 a = project(aFrom), b = project(aTo);
  vec2 dir = (b.xy - a.xy) * uSize;
  float len = length(dir);
  dir = len > 0.0001 ? dir / len : vec2(1.0, 0.0);
  vec2 side = vec2(-dir.y, dir.x);
  vec4 p = mix(a, b, aCorner.x);
  float reach = (aCorner.x * 2.0 - 1.0) * aStyle.x * 0.5;
  p.xy += (side * aCorner.y * aStyle.x + dir * reach) / uSize;
  p.z -= 0.00022;
  vPos = mix(aFrom, aTo, aCorner.x);
  vAlong = aCorner.x * len * 0.5;
  vDash = aStyle.y;
  vColor = aColor;
  gl_Position = p;
}`;

const lineFragment = `#version 300 es
precision highp float;
in vec4 vColor; in vec3 vPos; in float vAlong; in float vDash;
uniform float uCutZ, uCutY;
out vec4 color;
void main() {
  if (vPos.z > uCutZ + 0.001 || vPos.y > uCutY) discard;
  // Dashes follow a drawn centre line: long, gap, short, gap.
  if (vDash > 0.0) { float t = mod(vAlong, vDash); if ((t > vDash * 0.62 && t < vDash * 0.74) || t > vDash * 0.88) discard; }
  color = vec4(vColor.rgb * vColor.a, vColor.a);
}`;

class Growable {
  data = new Float32Array(1 << 14);
  length = 0;
  reserve(extra: number) {
    if (this.length + extra <= this.data.length) return;
    const next = new Float32Array(Math.max(this.data.length * 2, this.length + extra));
    next.set(this.data);
    this.data = next;
  }
}

/** Triangles: x y z r g b a per vertex. */
export class Faces extends Growable {
  quad(a: Vec3, b: Vec3, c: Vec3, d: Vec3, color: Rgba) { this.triangle(a, b, c, color); this.triangle(a, c, d, color); }
  triangle(a: Vec3, b: Vec3, c: Vec3, color: Rgba) {
    this.reserve(21);
    for (const p of [a, b, c]) {
      const o = this.length;
      this.data[o] = p[0]; this.data[o + 1] = p[1]; this.data[o + 2] = p[2];
      this.data[o + 3] = color[0]; this.data[o + 4] = color[1]; this.data[o + 5] = color[2]; this.data[o + 6] = color[3];
      this.length += 7;
    }
  }
}

/** Lines: from xyz, to xyz, r g b a, width, dash. Width and dash are device pixels. */
export class Lines extends Growable {
  add(a: Vec3, b: Vec3, color: Rgba, width: number, dash = 0) {
    this.reserve(12);
    const o = this.length;
    this.data.set(a, o); this.data.set(b, o + 3); this.data.set(color, o + 6);
    this.data[o + 10] = width; this.data[o + 11] = dash;
    this.length += 12;
  }
}

function compile(gl: WebGL2RenderingContext, vertex: string, fragment: string): WebGLProgram {
  const program = gl.createProgram()!;
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader) ?? "Shader error");
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) ?? "Link error");
  return program;
}

export class Renderer {
  private readonly gl: WebGL2RenderingContext;
  private readonly faceProgram: WebGLProgram;
  private readonly lineProgram: WebGLProgram;
  private readonly faceArray: WebGLVertexArrayObject;
  private readonly lineArray: WebGLVertexArrayObject;
  private readonly faceBuffer: WebGLBuffer;
  private readonly lineBuffer: WebGLBuffer;
  private readonly uniforms = new Map<WebGLProgram, Map<string, WebGLUniformLocation | null>>();

  static create(canvas: HTMLCanvasElement): Renderer | null {
    const gl = canvas.getContext("webgl2", { antialias: true, alpha: true, premultipliedAlpha: true, powerPreference: "low-power" });
    if (!gl) return null;
    try { return new Renderer(gl); } catch { return null; }
  }

  private constructor(gl: WebGL2RenderingContext) {
    this.gl = gl;
    this.faceProgram = compile(gl, faceVertex, faceFragment);
    this.lineProgram = compile(gl, lineVertex, lineFragment);

    this.faceArray = gl.createVertexArray()!;
    this.faceBuffer = gl.createBuffer()!;
    gl.bindVertexArray(this.faceArray);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.faceBuffer);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 28, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 28, 12);

    this.lineArray = gl.createVertexArray()!;
    gl.bindVertexArray(this.lineArray);
    const corners = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, corners);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, -1, 1, -1, 0, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this.lineBuffer = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.lineBuffer);
    for (const [slot, size, offset] of [[1, 3, 0], [2, 3, 12], [3, 4, 24], [4, 2, 40]] as const) {
      gl.enableVertexAttribArray(slot);
      gl.vertexAttribPointer(slot, size, gl.FLOAT, false, 48, offset);
      gl.vertexAttribDivisor(slot, 1);
    }
    gl.bindVertexArray(null);
  }

  private at(program: WebGLProgram, name: string) {
    let names = this.uniforms.get(program);
    if (!names) this.uniforms.set(program, (names = new Map()));
    if (!names.has(name)) names.set(name, this.gl.getUniformLocation(program, name));
    return names.get(name)!;
  }

  private setFrame(program: WebGLProgram, frame: Frame) {
    const gl = this.gl;
    gl.useProgram(program);
    gl.uniform3fv(this.at(program, "uRight"), frame.basis.right);
    gl.uniform3fv(this.at(program, "uUp"), frame.basis.up);
    gl.uniform3fv(this.at(program, "uInto"), frame.basis.into);
    gl.uniform3fv(this.at(program, "uTarget"), frame.target);
    gl.uniform2fv(this.at(program, "uOrigin"), frame.origin);
    gl.uniform2f(this.at(program, "uSize"), gl.drawingBufferWidth, gl.drawingBufferHeight);
    gl.uniform1f(this.at(program, "uScale"), frame.scale);
    gl.uniform1f(this.at(program, "uCutZ"), frame.cutZ);
    gl.uniform1f(this.at(program, "uCutY"), frame.cutY);
  }

  private drawFaces(faces: Faces) {
    const gl = this.gl;
    if (!faces.length) return;
    gl.bindVertexArray(this.faceArray);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.faceBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, faces.data.subarray(0, faces.length), gl.DYNAMIC_DRAW);
    gl.drawArrays(gl.TRIANGLES, 0, faces.length / 7);
  }

  private drawLines(lines: Lines, frame: Frame) {
    const gl = this.gl;
    if (!lines.length) return;
    this.setFrame(this.lineProgram, frame);
    gl.bindVertexArray(this.lineArray);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.lineBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, lines.data.subarray(0, lines.length), gl.DYNAMIC_DRAW);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, lines.length / 12);
  }

  render(frame: Frame, scene: { ground: Lines; solid: Faces; edges: Lines; glass: Faces; marks: Faces; markLines: Lines; overLines: Lines; over: Faces }) {
    const gl = this.gl;
    const { faceProgram } = this;
    gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
    gl.clearColor(0, 0, 0, 0);
    gl.depthMask(true);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

    // The shadow first, flat on the ground, then the setting-out lines over it.
    gl.disable(gl.DEPTH_TEST);
    if (frame.shadow[3] > 0.003) {
      gl.disable(gl.BLEND);
      this.setFrame(faceProgram, frame);
      gl.uniform1f(this.at(faceProgram, "uShadow"), 1);
      gl.uniform4fv(this.at(faceProgram, "uShadowColor"), frame.shadow);
      this.drawFaces(scene.solid);
      gl.enable(gl.BLEND);
    }
    this.drawLines(scene.ground, { ...frame, cutZ: 1e3, cutY: 1e3 });

    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    this.setFrame(faceProgram, frame);
    gl.uniform1f(this.at(faceProgram, "uShadow"), 0);
    gl.uniform4fv(this.at(faceProgram, "uInk"), frame.ink);
    this.drawFaces(scene.solid);
    this.drawLines(scene.edges, frame);

    this.setFrame(faceProgram, { ...frame, cutZ: 1e3, cutY: 1e3 });
    gl.uniform4f(this.at(faceProgram, "uInk"), 0, 0, 0, 0);
    this.drawFaces(scene.marks);
    this.drawLines(scene.markLines, { ...frame, cutZ: 1e3, cutY: 1e3 });

    gl.depthMask(false);
    this.setFrame(faceProgram, frame);
    this.drawFaces(scene.glass);
    gl.depthMask(true);

    // The force's path shows through the members it runs in.
    if (scene.overLines.length || scene.over.length) {
      gl.disable(gl.DEPTH_TEST);
      this.drawLines(scene.overLines, { ...frame, cutZ: 1e3, cutY: 1e3 });
      this.setFrame(faceProgram, { ...frame, cutZ: 1e3, cutY: 1e3 });
      gl.uniform4f(this.at(faceProgram, "uInk"), 0, 0, 0, 0);
      this.drawFaces(scene.over);
    }
  }
}
