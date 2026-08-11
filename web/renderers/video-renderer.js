const VERTEX_SHADER = `
  precision highp float;
  attribute vec2 a_position;
  attribute vec2 a_uv;
  varying vec2 v_uv;

  void main() {
    v_uv = a_uv;
    gl_Position = vec4(a_position, 0.0, 1.0);
  }
`;

// YUV 色度抠像（chroma key）：把视频里的纯绿背景抠成透明。
// 在 YCbCr 空间中测量像素与绿幕色的色度距离，距离远 = 前景不透明，
// 距离近 = 背景透明，中间用 smoothstep 羽化；再按前景比例做 despill 去除绿边。
const FRAGMENT_SHADER = `
  precision mediump float;
  varying vec2 v_uv;
  uniform sampler2D u_texture;
  uniform vec2 u_keyChroma;
  uniform float u_keySensitivity;
  uniform float u_keySmooth;
  uniform float u_despill;

  void main() {
    vec4 tex = texture2D(u_texture, v_uv);
    // RGB -> YCbCr（ITU-R BT.601 全范围）
    float cb = 0.5 - 0.168736 * tex.r - 0.331264 * tex.g + 0.5 * tex.b;
    float cr = 0.5 + 0.5 * tex.r - 0.418688 * tex.g - 0.081312 * tex.b;
    float dist = distance(vec2(cb, cr), u_keyChroma);
    // dist 小 = 接近绿幕 = 透明；dist 大 = 前景 = 不透明
    float alpha = smoothstep(u_keySensitivity, u_keySensitivity + u_keySmooth, dist);
    // despill：把前景边缘渗入的绿色按比例削掉
    float spill = max(tex.g - max(tex.r, tex.b), 0.0);
    vec3 rgb = tex.rgb - spill * u_despill * (1.0 - alpha);
    gl_FragColor = vec4(rgb * alpha, alpha);
  }
`;

const CHROMA_KEY = [0.168736, 0.081312]; // 纯绿 (0, 1, 0) 的 Cb/Cr

function compileShader(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    throw new Error(gl.getShaderInfoLog(shader));
  }
  return shader;
}

function createProgram(gl) {
  const program = gl.createProgram();
  gl.attachShader(program, compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER));
  gl.attachShader(program, compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    throw new Error(gl.getProgramInfoLog(program));
  }
  return program;
}

export class VideoRenderer {
  constructor(canvas, options) {
    this.canvas = canvas;
    this.options = options;
    this.clips = options.clips;
    this.mood = 'walk';
    this.speedRatio = 1;
    this.currentVideo = null;
    this.videos = {};
    this.ready = false;
    this.raf = 0;
    this.disposed = false;
    void this.initialize();
  }

  async initialize() {
    try {
      // 预创建并加载全部 clip 视频（静音、内联播放，保证无手势可自动播放）
      await Promise.all(Object.entries(this.clips).map(async ([mood, source]) => {
        const video = document.createElement('video');
        video.muted = true;
        video.playsInline = true;
        video.preload = 'auto';
        video.loop = mood !== 'scare';
        video.src = source;
        this.videos[mood] = video;
        if (video.readyState < 1) await new Promise((resolve) => {
          video.addEventListener('loadedmetadata', resolve, { once: true });
          video.addEventListener('error', () => resolve(), { once: true });
        });
      }));

      const first = this.videos[this.mood];
      this.canvas.width = first.videoWidth || this.options.maxSize;
      this.canvas.height = first.videoHeight || this.options.maxSize;

      const gl = this.canvas.getContext('webgl', {
        alpha: true,
        antialias: true,
        premultipliedAlpha: true,
        preserveDrawingBuffer: true
      });
      if (!gl) return;

      const program = createProgram(gl);
      const positions = new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]);
      const uvs = new Float32Array([0, 1, 1, 1, 0, 0, 1, 0]);

      const positionBuffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, positions, gl.STATIC_DRAW);
      const positionLocation = gl.getAttribLocation(program, 'a_position');
      gl.enableVertexAttribArray(positionLocation);
      gl.vertexAttribPointer(positionLocation, 2, gl.FLOAT, false, 0, 0);

      const uvBuffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, uvBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, uvs, gl.STATIC_DRAW);
      const uvLocation = gl.getAttribLocation(program, 'a_uv');
      gl.enableVertexAttribArray(uvLocation);
      gl.vertexAttribPointer(uvLocation, 2, gl.FLOAT, false, 0, 0);

      const texture = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

      gl.useProgram(program);
      gl.uniform1i(gl.getUniformLocation(program, 'u_texture'), 0);
      const key = this.options.key || {};
      gl.uniform2fv(gl.getUniformLocation(program, 'u_keyChroma'), new Float32Array(CHROMA_KEY));
      gl.uniform1f(gl.getUniformLocation(program, 'u_keySensitivity'), key.sensitivity ?? 0.14);
      gl.uniform1f(gl.getUniformLocation(program, 'u_keySmooth'), key.smooth ?? 0.07);
      gl.uniform1f(gl.getUniformLocation(program, 'u_despill'), key.despill ?? 0.5);

      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

      this.gl = gl;
      this.program = program;
      this.texture = texture;
      this.ready = true;
      this.currentVideo = first;
      this.applyPlayback();
      this.loop();
    } catch (error) {
      console.error('Video renderer unavailable.', error);
    }
  }

  setMood(mood) {
    if (!this.ready || this.mood === mood || !this.videos[mood]) return;
    this.mood = mood;
    const next = this.videos[mood];
    const previous = this.currentVideo;
    this.currentVideo = next;
    if (previous && previous !== next) previous.pause();
    if (next.loop === false) next.currentTime = 0;
    this.applyPlayback();
  }

  setSpeed(ratio) {
    this.speedRatio = ratio;
    if (this.ready) this.applyPlayback();
  }

  setFacing(direction) {
    this.canvas.style.setProperty('--facing', String(direction >= 0 ? 1 : -1));
  }

  applyPlayback() {
    if (!this.currentVideo) return;
    const video = this.currentVideo;
    if (this.mood === 'walk') {
      // 行走：播放速度与移动速度挂钩，speed 归零（发呆/冻结）则定格
      const rate = Math.min(Math.max(this.speedRatio, 0), 3);
      if (rate <= 0.02) {
        video.pause();
        return;
      }
      video.playbackRate = rate;
    } else {
      video.playbackRate = 1;
    }
    if (video.paused) video.play().catch(() => {});
  }

  loop() {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(() => this.loop());
    if (!this.ready || !this.currentVideo) return;
    const video = this.currentVideo;

    // 惊吓动画播完自动回到行走
    if (this.mood === 'scare' && video.ended) {
      this.setMood('walk');
      return;
    }

    if (video.readyState >= 2) {
      const gl = this.gl;
      gl.viewport(0, 0, this.canvas.width, this.canvas.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(this.program);
      gl.bindTexture(gl.TEXTURE_2D, this.texture);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, video);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    for (const video of Object.values(this.videos)) video.pause();
  }
}
