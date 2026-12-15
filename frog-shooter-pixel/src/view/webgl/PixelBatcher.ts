import { PixelAtlasManifest, SpriteRect } from '../../../tools/build-pixel-atlas';
import { LabelAtlasCache } from './LabelAtlasCache';

const VERT_SRC = `
attribute vec2 a_pos;
attribute vec2 a_uv;
attribute vec4 a_color;
attribute vec2 a_extra; // x = hitFlash [0..1], y = texSlot [0 or 1]

uniform vec2 u_viewSize;

varying vec2 v_uv;
varying vec4 v_color;
varying vec2 v_extra;

void main() {
  vec2 clip = (a_pos / u_viewSize) * 2.0 - 1.0;
  gl_Position = vec4(clip.x, -clip.y, 0.0, 1.0);
  v_uv = a_uv;
  v_color = a_color;
  v_extra = a_extra;
}
`;

const FRAG_SRC = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec2 v_uv;
varying vec4 v_color;
varying vec2 v_extra;

uniform sampler2D u_tex0;
uniform sampler2D u_tex1;
uniform sampler2D u_tex2;

void main() {
  vec4 tex = v_extra.y < 0.5
    ? texture2D(u_tex0, v_uv)
    : (v_extra.y < 1.5 ? texture2D(u_tex1, v_uv) : texture2D(u_tex2, v_uv));
  vec3 tinted = tex.rgb * v_color.rgb;
  vec3 finalRgb = mix(tinted, vec3(1.0, 1.0, 1.0), clamp(v_extra.x, 0.0, 1.0));
  gl_FragColor = vec4(finalRgb, tex.a * v_color.a);
}
`;

const MAX_QUADS = 2048;
const FLOATS_PER_VERT = 10;
const FLOATS_PER_QUAD = FLOATS_PER_VERT * 4;

export class PixelBatcher {
  private readonly gl: WebGLRenderingContext;
  private program!: WebGLProgram;
  private vbo!: WebGLBuffer;
  private ibo!: WebGLBuffer;
  private readonly verts = new Float32Array(MAX_QUADS * FLOATS_PER_QUAD);
  private uViewSizeLoc: WebGLUniformLocation | null = null;
  private atlasImage: TexImageSource | null = null;
  private contextLost = false;

  private tex0!: WebGLTexture;
  private tex1!: WebGLTexture;
  private dummyTex2!: WebGLTexture;
  private tex2: WebGLTexture | null = null;
  private readonly sceneTextures = new Map<string, WebGLTexture>();
  private readonly sceneImages = new Map<string, TexImageSource>();
  private activeSceneKey = '';
  private static readonly MAX_SCENE_TEXTURES = 2;
  private manifest!: PixelAtlasManifest;
  public readonly labelCache: LabelAtlasCache;

  // Pre-allocated zero-GC typed arrays for drawNineSlice
  private readonly nsX = new Float32Array(4);
  private readonly nsY = new Float32Array(4);
  private readonly nsU = new Float32Array(4);
  private readonly nsV = new Float32Array(4);

  private quadCount = 0;
  private additiveMode = false;
  public drawCallsThisFrame = 0;
  public viewW = 450;
  public viewH = 800;
  private physW = 900;
  private physH = 1600;

  constructor(
    canvas: HTMLCanvasElement,
    createOffscreen: (w: number, h: number) => HTMLCanvasElement
  ) {
    const gl = canvas.getContext('webgl', {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      premultipliedAlpha: false
    });
    if (!gl) throw new Error('WebGL 1.0 context unavailable');
    this.gl = gl;
    if (typeof canvas.addEventListener === 'function') {
      canvas.addEventListener('webglcontextlost', (e) => {
        e.preventDefault();
        this.contextLost = true;
      });
      canvas.addEventListener('webglcontextrestored', () => {
        this.contextLost = false;
        this.setupGlState();
        if (this.atlasImage && this.manifest) {
          this.labelCache.dirty = true;
          this.labelCache.needsFullUpload = true;
          this.initAtlas(this.atlasImage, this.manifest);
          this.sceneTextures.clear();
          this.tex2 = null;
          if (this.activeSceneKey && this.sceneImages.has(this.activeSceneKey)) {
            this.uploadSceneTexture(this.activeSceneKey, this.sceneImages.get(this.activeSceneKey)!);
            this.tex2 = this.sceneTextures.get(this.activeSceneKey) ?? null;
          }
        }
      });
    }
    this.labelCache = new LabelAtlasCache(createOffscreen, () => this.flush());
    this.setupGlState();
  }

  private setupGlState(): void {
    const gl = this.gl;
    this.program = this.compileProgram(VERT_SRC, FRAG_SRC);
    gl.useProgram(this.program);

    this.vbo = gl.createBuffer()!;
    this.ibo = gl.createBuffer()!;

    const indices = new Uint16Array(MAX_QUADS * 6);
    for (let i = 0; i < MAX_QUADS; i++) {
      const vi = i * 4;
      const ii = i * 6;
      indices[ii] = vi;
      indices[ii + 1] = vi + 1;
      indices[ii + 2] = vi + 2;
      indices[ii + 3] = vi;
      indices[ii + 4] = vi + 2;
      indices[ii + 5] = vi + 3;
    }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.ibo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);

    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    gl.bufferData(gl.ARRAY_BUFFER, this.verts.byteLength, gl.DYNAMIC_DRAW);

    const stride = FLOATS_PER_VERT * 4;
    const bindAttr = (name: string, size: number, offsetFloats: number) => {
      const loc = gl.getAttribLocation(this.program, name);
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, size, gl.FLOAT, false, stride, offsetFloats * 4);
    };
    bindAttr('a_pos', 2, 0);
    bindAttr('a_uv', 2, 2);
    bindAttr('a_color', 4, 4);
    bindAttr('a_extra', 2, 8);

    this.uViewSizeLoc = gl.getUniformLocation(this.program, 'u_viewSize');
    gl.uniform1i(gl.getUniformLocation(this.program, 'u_tex0'), 0);
    gl.uniform1i(gl.getUniformLocation(this.program, 'u_tex1'), 1);
    gl.uniform1i(gl.getUniformLocation(this.program, 'u_tex2'), 2);

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

    // Bind 1x1 dummy transparent texture to TEXTURE2 so sampling u_tex2 before scene load never warns!
    this.dummyTex2 = gl.createTexture()!;
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, this.dummyTex2);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 0]));
  }

  private compileProgram(vsSrc: string, fsSrc: string): WebGLProgram {
    const gl = this.gl;
    const compile = (type: number, src: string) => {
      const sh = gl.createShader(type)!;
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        const log = gl.getShaderInfoLog(sh);
        gl.deleteShader(sh);
        throw new Error(`Shader error: ${log}`);
      }
      return sh;
    };
    const vs = compile(gl.VERTEX_SHADER, vsSrc);
    const fs = compile(gl.FRAGMENT_SHADER, fsSrc);
    const prog = gl.createProgram()!;
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      throw new Error(`Link error: ${gl.getProgramInfoLog(prog)}`);
    }
    return prog;
  }

  public initAtlas(image: TexImageSource, manifest: PixelAtlasManifest): void {
    const gl = this.gl;
    this.atlasImage = image;
    this.manifest = manifest;

    // Texture 0: Crisp Pixel Art Atlas (STRICT gl.NEAREST — razor sharp pixels, zero blur!)
    this.tex0 = gl.createTexture()!;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.tex0);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, 0);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);

    // Texture 1: Cached Chinese UI Label Atlas
    this.tex1 = gl.createTexture()!;
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.tex1);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.labelCache.source);
    this.labelCache.markClean();
  }

  public resizeViewport(
    canvas: HTMLCanvasElement,
    physicalW: number,
    physicalH: number,
    logicalW: number,
    logicalH: number
  ): void {
    if (canvas.width !== physicalW || canvas.height !== physicalH) {
      canvas.width = physicalW;
      canvas.height = physicalH;
    }
    this.physW = physicalW;
    this.physH = physicalH;
    this.viewW = logicalW;
    this.viewH = logicalH;
  }

  public beginFrame(clearR = 0.08, clearG = 0.11, clearB = 0.16): void {
    this.drawCallsThisFrame = 0;
    this.quadCount = 0;
    this.additiveMode = false;
    if (this.contextLost || (typeof this.gl.isContextLost === 'function' && this.gl.isContextLost())) return;
    const gl = this.gl;

    gl.viewport(0, 0, this.physW, this.physH);
    gl.disable(gl.SCISSOR_TEST);
    gl.clearColor(clearR, clearG, clearB, 1.0);
    gl.clear(gl.COLOR_BUFFER_BIT);

    gl.useProgram(this.program);
    gl.uniform2f(this.uViewSizeLoc, this.viewW, this.viewH);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  }

  public setAdditive(additive: boolean): void {
    if (this.additiveMode === additive) return;
    this.flush();
    this.additiveMode = additive;
    const gl = this.gl;
    if (additive) {
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    } else {
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    }
  }

  public setScissorLogical(x: number, y: number, w: number, h: number): void {
    this.flush();
    const gl = this.gl;
    const sx = Math.round((x / this.viewW) * this.physW);
    const sw = Math.round((w / this.viewW) * this.physW);
    const sh = Math.round((h / this.viewH) * this.physH);
    const sy = Math.round(this.physH - ((y + h) / this.viewH) * this.physH);
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(sx, Math.max(0, sy), Math.max(1, sw), Math.max(1, sh));
  }

  public clearScissor(): void {
    this.flush();
    this.gl.disable(this.gl.SCISSOR_TEST);
  }

  public flush(): void {
    if (this.quadCount === 0) return;
    if (this.contextLost) {
      this.quadCount = 0;
      return;
    }
    const gl = this.gl;

    if (this.labelCache.dirty) {
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, this.tex1);
      const strip = this.labelCache.extractDirtyStrip();
      if (strip) {
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, strip.y, gl.RGBA, gl.UNSIGNED_BYTE, strip.canvas);
      } else {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.labelCache.source);
      }
      this.labelCache.markClean();
    }

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.tex0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.tex1);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, this.tex2 ?? this.dummyTex2);

    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.verts.subarray(0, this.quadCount * FLOATS_PER_QUAD));
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.ibo);
    gl.drawElements(gl.TRIANGLES, this.quadCount * 6, gl.UNSIGNED_SHORT, 0);

    this.drawCallsThisFrame++;
    this.quadCount = 0;
  }

  public getFrame(name: string): SpriteRect | undefined {
    return this.manifest.frames[name];
  }

  public uploadSceneTexture(key: string, image: TexImageSource): void {
    this.sceneImages.set(key, image);
    if (this.contextLost) return;
    const gl = this.gl;
    let tex = this.sceneTextures.get(key);
    if (tex) {
      // Touch LRU order
      this.sceneTextures.delete(key);
      this.sceneTextures.set(key, tex);
    } else {
      // Evict LRU scene textures beyond cap = 2 to keep VRAM lean on low-end phones
      while (this.sceneTextures.size >= PixelBatcher.MAX_SCENE_TEXTURES) {
        let evictKey: string | null = null;
        for (const k of this.sceneTextures.keys()) {
          if (k !== key && k !== this.activeSceneKey) {
            evictKey = k;
            break;
          }
        }
        if (!evictKey) break;
        const oldTex = this.sceneTextures.get(evictKey)!;
        this.sceneTextures.delete(evictKey);
        if (this.tex2 === oldTex) this.tex2 = null;
        gl.deleteTexture(oldTex);
      }
      tex = gl.createTexture()!;
      this.sceneTextures.set(key, tex);
    }
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, 0);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    if (this.activeSceneKey === key) {
      this.tex2 = tex;
    }
  }

  public hasSceneTexture(key: string): boolean {
    return this.sceneTextures.has(key) || this.sceneImages.has(key);
  }

  public drawSceneTiled(
    key: string,
    scrollY: number,
    xOff = 0,
    tileH = 600,
    r = 1,
    g = 1,
    b = 1,
    a = 1
  ): boolean {
    let tex = this.sceneTextures.get(key);
    if (!tex) {
      const cachedImg = this.sceneImages.get(key);
      if (!cachedImg) return false;
      this.uploadSceneTexture(key, cachedImg);
      tex = this.sceneTextures.get(key);
      if (!tex) return false;
    }
    if (this.tex2 !== tex) {
      this.flush();
      this.tex2 = tex;
      this.activeSceneKey = key;
      // Touch LRU
      this.sceneTextures.delete(key);
      this.sceneTextures.set(key, tex);
    }
    const startY = ((Math.floor(scrollY) % tileH) + tileH) % tileH - tileH;
    const x0 = xOff;
    const x1 = xOff + this.viewW;
    for (let y = startY; y < this.viewH + 2; y += tileH) {
      const y1 = y + tileH;
      this.pushRawQuad(x0, y, x1, y, x1, y1, x0, y1, 0, 0, 1, 1, r, g, b, a, 0, 2);
    }
    return true;
  }

  private pushRawQuad(
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    x3: number,
    y3: number,
    u0: number,
    v0: number,
    u1: number,
    v1: number,
    r: number,
    g: number,
    b: number,
    a: number,
    flash: number,
    texSlot: number
  ): void {
    if (this.quadCount >= MAX_QUADS) {
      this.flush();
    }
    let o = this.quadCount * FLOATS_PER_QUAD;
    const v = this.verts;

    v[o++] = x0; v[o++] = y0; v[o++] = u0; v[o++] = v0;
    v[o++] = r; v[o++] = g; v[o++] = b; v[o++] = a; v[o++] = flash; v[o++] = texSlot;

    v[o++] = x1; v[o++] = y1; v[o++] = u1; v[o++] = v0;
    v[o++] = r; v[o++] = g; v[o++] = b; v[o++] = a; v[o++] = flash; v[o++] = texSlot;

    v[o++] = x2; v[o++] = y2; v[o++] = u1; v[o++] = v1;
    v[o++] = r; v[o++] = g; v[o++] = b; v[o++] = a; v[o++] = flash; v[o++] = texSlot;

    v[o++] = x3; v[o++] = y3; v[o++] = u0; v[o++] = v1;
    v[o++] = r; v[o++] = g; v[o++] = b; v[o++] = a; v[o++] = flash; v[o++] = texSlot;

    this.quadCount++;
  }

  public drawSprite(
    frameName: string,
    x: number,
    y: number,
    w?: number,
    h?: number,
    anchorX = 0.5,
    anchorY = 0.5,
    rotation = 0,
    r = 1,
    g = 1,
    b = 1,
    a = 1,
    flash = 0
  ): void {
    const fr = this.manifest.frames[frameName];
    if (!fr) return;
    const dw = w ?? fr.w;
    const dh = h ?? fr.h;
    const u0 = fr.x / this.manifest.width;
    const v0 = fr.y / this.manifest.height;
    const u1 = (fr.x + fr.w) / this.manifest.width;
    const v1 = (fr.y + fr.h) / this.manifest.height;

    const lx0 = -dw * anchorX;
    const ly0 = -dh * anchorY;
    const lx1 = lx0 + dw;
    const ly1 = ly0 + dh;

    if (rotation === 0) {
      this.pushRawQuad(
        x + lx0, y + ly0,
        x + lx1, y + ly0,
        x + lx1, y + ly1,
        x + lx0, y + ly1,
        u0, v0, u1, v1,
        r, g, b, a, flash, 0
      );
    } else {
      const c = Math.cos(rotation);
      const s = Math.sin(rotation);
      this.pushRawQuad(
        x + lx0 * c - ly0 * s, y + lx0 * s + ly0 * c,
        x + lx1 * c - ly0 * s, y + lx1 * s + ly0 * c,
        x + lx1 * c - ly1 * s, y + lx1 * s + ly1 * c,
        x + lx0 * c - ly1 * s, y + lx0 * s + ly1 * c,
        u0, v0, u1, v1,
        r, g, b, a, flash, 0
      );
    }
  }

  /**
   * 切片绘制精灵的子矩形区域（用于 Boss 被击败时的真实 4x4 像素碎片爆炸散架演出！）
   */
  public drawSpriteSubRect(
    frameName: string,
    subX0: number,
    subY0: number,
    subX1: number,
    subY1: number,
    x: number,
    y: number,
    w: number,
    h: number,
    rotation = 0,
    r = 1,
    g = 1,
    b = 1,
    a = 1,
    flash = 0
  ): void {
    const fr = this.manifest.frames[frameName];
    if (!fr) return;
    const u0 = (fr.x + fr.w * subX0) / this.manifest.width;
    const v0 = (fr.y + fr.h * subY0) / this.manifest.height;
    const u1 = (fr.x + fr.w * subX1) / this.manifest.width;
    const v1 = (fr.y + fr.h * subY1) / this.manifest.height;

    const hw = w * 0.5;
    const hh = h * 0.5;
    const c = Math.cos(rotation);
    const s = Math.sin(rotation);
    this.pushRawQuad(
      x - hw * c + hh * s, y - hw * s - hh * c,
      x + hw * c + hh * s, y + hw * s - hh * c,
      x + hw * c - hh * s, y + hw * s + hh * c,
      x - hw * c - hh * s, y - hw * s + hh * c,
      u0, v0, u1, v1,
      r, g, b, a, flash, 0
    );
  }

  public drawRect(
    x: number,
    y: number,
    w: number,
    h: number,
    r: number,
    g: number,
    b: number,
    a = 1
  ): void {
    this.drawSprite('solid_white', x, y, w, h, 0, 0, 0, r, g, b, a, 0);
  }

  public drawLine(
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    thickness: number,
    r: number,
    g: number,
    b: number,
    a = 1
  ): void {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy);
    if (len < 0.5) return;
    const ang = Math.atan2(dy, dx);
    this.drawSprite('solid_white', (x1 + x2) * 0.5, (y1 + y2) * 0.5, len, thickness, 0.5, 0.5, ang, r, g, b, a, 0);
  }

  /**
   * 像素九宫格（9-Slice）渲染器：边角保持 1:1 锐利像素边框不拉伸，中间区域自由伸缩
   */
  public drawNineSlice(
    frameName: string,
    x: number,
    y: number,
    w: number,
    h: number,
    cornerSrc = 6,
    pixelScale = 2,
    r = 1,
    g = 1,
    b = 1,
    a = 1,
    flash = 0
  ): void {
    const fr = this.manifest.frames[frameName];
    if (!fr) return;
    const aw = this.manifest.width;
    const ah = this.manifest.height;
    const cd = Math.min(cornerSrc * pixelScale, w * 0.45, h * 0.45);

    const xs = this.nsX;
    xs[0] = x; xs[1] = x + cd; xs[2] = x + w - cd; xs[3] = x + w;
    const ys = this.nsY;
    ys[0] = y; ys[1] = y + cd; ys[2] = y + h - cd; ys[3] = y + h;
    const us = this.nsU;
    us[0] = fr.x / aw;
    us[1] = (fr.x + cornerSrc) / aw;
    us[2] = (fr.x + fr.w - cornerSrc) / aw;
    us[3] = (fr.x + fr.w) / aw;
    const vs = this.nsV;
    vs[0] = fr.y / ah;
    vs[1] = (fr.y + cornerSrc) / ah;
    vs[2] = (fr.y + fr.h - cornerSrc) / ah;
    vs[3] = (fr.y + fr.h) / ah;

    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 3; col++) {
        const qw = xs[col + 1] - xs[col];
        const qh = ys[row + 1] - ys[row];
        if (qw <= 0.1 || qh <= 0.1) continue;
        this.pushRawQuad(
          xs[col], ys[row],
          xs[col + 1], ys[row],
          xs[col + 1], ys[row + 1],
          xs[col], ys[row + 1],
          us[col], vs[row], us[col + 1], vs[row + 1],
          r, g, b, a, flash, 0
        );
      }
    }
  }

  /**
   * 单 DrawCall 像素位图字体渲染器（专用于战斗高频跳字、木桶血量、门数字与 DPS，0 CPU 光栅化！）
   */
  public drawBitmapNumber(
    text: string,
    cx: number,
    cy: number,
    scale = 2.0,
    r = 1,
    g = 1,
    b = 1,
    a = 1,
    align: 'center' | 'left' | 'right' = 'center'
  ): void {
    const stepX = 6 * scale;
    const totalW = text.length * stepX;
    let startX = align === 'center' ? cx - totalW * 0.5 : align === 'right' ? cx - totalW : cx;

    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (ch !== ' ') {
        const fr = this.manifest.frames[`font_${ch}`];
        if (fr) {
          this.drawSprite(
            `font_${ch}`,
            startX + stepX * 0.5,
            cy,
            fr.w * scale,
            fr.h * scale,
            0.5,
            0.5,
            0,
            r,
            g,
            b,
            a,
            0
          );
        }
      }
      startX += stepX;
    }
  }

  /**
   * 渲染缓存图集中的中文标签（仅在首次出现时光栅化 1 次，之后与精灵同一个 DrawCall 合批渲染！）
   */
  public drawLabel(
    text: string,
    x: number,
    y: number,
    fontPx: number,
    colorHex = '#FFFFFF',
    align: 'center' | 'left' | 'right' = 'center',
    alpha = 1,
    strokePx = 3,
    maxWidth?: number
  ): void {
    if (!text) return;
    const entry = this.labelCache.getOrBake(text, fontPx, colorHex, strokePx);
    let drawW = entry.w;
    let drawH = entry.h;
    if (maxWidth && maxWidth > 0 && drawW > maxWidth) {
      const s = maxWidth / drawW;
      drawW = maxWidth;
      drawH = entry.h * Math.max(0.76, s);
    }
    const ox = align === 'center' ? -drawW * 0.5 : align === 'right' ? -drawW : 0;
    const oy = -drawH * 0.5;
    this.pushRawQuad(
      x + ox, y + oy,
      x + ox + drawW, y + oy,
      x + ox + drawW, y + oy + drawH,
      x + ox, y + oy + drawH,
      entry.u0, entry.v0, entry.u1, entry.v1,
      1, 1, 1, alpha, 0, 1
    );
  }
}
