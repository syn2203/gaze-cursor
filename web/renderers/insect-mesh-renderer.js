const VERTEX_SHADER = `
  precision highp float;
  attribute vec2 a_point;
  uniform float u_phase;
  uniform float u_aspect;
  uniform vec2 u_bodyMotion;
  uniform vec2 u_outward;
  uniform vec2 u_legPivotX;
  uniform vec4 u_legPivotY;
  uniform vec4 u_legCenter;
  uniform vec4 u_legRadius;
  uniform vec4 u_legAmplitude;
  uniform vec4 u_legPhase;
  uniform vec2 u_antennaPivotX;
  uniform vec4 u_antennaShape;
  uniform vec2 u_antennaMotion;
  varying vec2 v_uv;

  float band(float value, float center, float radius) {
    return 1.0 - smoothstep(radius * 0.58, radius, abs(value - center));
  }

  vec2 bend(vec2 point, vec2 pivot, float angle, float weight) {
    vec2 scale = vec2(u_aspect, 1.0);
    vec2 relative = (point - pivot) * scale;
    float sine = sin(angle);
    float cosine = cos(angle);
    vec2 rotated = vec2(
      relative.x * cosine - relative.y * sine,
      relative.x * sine + relative.y * cosine
    ) / scale + pivot;
    return mix(point, rotated, clamp(weight, 0.0, 1.0));
  }

  vec2 deformInsect(vec2 point) {
    float bodyPhase = u_phase * u_bodyMotion.y;
    float bodyWeight = band(point.x, 0.5, 0.24) * band(point.y, 0.52, 0.36);
    point = bend(point, vec2(0.5, 0.52), sin(bodyPhase) * u_bodyMotion.x, bodyWeight);

    float side = point.x < 0.5 ? 1.0 : -1.0;
    float oppositePhase = side < 0.0 ? 3.14159265 : 0.0;
    float outward = smoothstep(u_outward.x, u_outward.y, abs(point.x - 0.5));
    float pivotX = side > 0.0 ? u_legPivotX.x : u_legPivotX.y;

    float frontWave = sin(u_phase + u_legPhase.x + oppositePhase) * u_legAmplitude.x;
    float middleWave = sin(u_phase + u_legPhase.y + oppositePhase) * u_legAmplitude.y;
    float rearWave = sin(u_phase + u_legPhase.z + oppositePhase) * u_legAmplitude.z;
    float fourthWave = sin(u_phase + u_legPhase.w + oppositePhase) * u_legAmplitude.w;
    point = bend(point, vec2(pivotX, u_legPivotY.x), frontWave * side,
      outward * band(point.y, u_legCenter.x, u_legRadius.x));
    point = bend(point, vec2(pivotX, u_legPivotY.y), middleWave * side,
      outward * band(point.y, u_legCenter.y, u_legRadius.y));
    point = bend(point, vec2(pivotX, u_legPivotY.z), rearWave * side,
      outward * band(point.y, u_legCenter.z, u_legRadius.z));
    point = bend(point, vec2(pivotX, u_legPivotY.w), fourthWave * side,
      outward * band(point.y, u_legCenter.w, u_legRadius.w));

    float antennaPivotX = side > 0.0 ? u_antennaPivotX.x : u_antennaPivotX.y;
    float antennaWave = sin(u_phase * u_antennaMotion.x + side * u_antennaMotion.y)
      * u_antennaShape.w;
    float antennaWeight = outward
      * (1.0 - smoothstep(u_antennaShape.y, u_antennaShape.z, point.y));
    return bend(point, vec2(antennaPivotX, u_antennaShape.x), antennaWave * side, antennaWeight);
  }

  void main() {
    vec2 deformed = deformInsect(a_point);
    v_uv = a_point;
    gl_Position = vec4(deformed.x * 2.0 - 1.0, 1.0 - deformed.y * 2.0, 0.0, 1.0);
  }
`;

const FRAGMENT_SHADER = `
  precision mediump float;
  uniform sampler2D u_texture;
  varying vec2 v_uv;

  void main() {
    gl_FragColor = texture2D(u_texture, v_uv);
  }
`;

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

function createMesh(columns, rows) {
  const points = [];
  const indices = [];
  for (let row = 0; row <= rows; row += 1) {
    for (let column = 0; column <= columns; column += 1) {
      points.push(column / columns, row / rows);
    }
  }
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      const topLeft = row * (columns + 1) + column;
      const topRight = topLeft + 1;
      const bottomLeft = topLeft + columns + 1;
      const bottomRight = bottomLeft + 1;
      indices.push(topLeft, bottomLeft, topRight, topRight, bottomLeft, bottomRight);
    }
  }
  return { points: new Float32Array(points), indices: new Uint16Array(indices) };
}

function setVector(gl, program, name, values) {
  const location = gl.getUniformLocation(program, name);
  const vector = new Float32Array(values);
  if (values.length === 2) gl.uniform2fv(location, vector);
  else if (values.length === 3) gl.uniform3fv(location, vector);
  else gl.uniform4fv(location, vector);
}

function setDeformation(gl, program, profile) {
  if (profile.legs.length < 3 || profile.legs.length > 4) {
    throw new Error('The mesh renderer supports three or four leg pairs');
  }
  const legs = [...profile.legs];
  if (legs.length === 3) {
    legs.push({ pivotY: 0.5, center: 0.5, radius: 1, amplitude: 0, phase: 0 });
  }
  const body = profile.body ?? { sway: 0, speed: 1 };
  setVector(gl, program, 'u_bodyMotion', [body.sway, body.speed]);
  setVector(gl, program, 'u_outward', profile.outward);
  setVector(gl, program, 'u_legPivotX', profile.legPivotX);
  setVector(gl, program, 'u_legPivotY', legs.map((leg) => leg.pivotY));
  setVector(gl, program, 'u_legCenter', legs.map((leg) => leg.center));
  setVector(gl, program, 'u_legRadius', legs.map((leg) => leg.radius));
  setVector(gl, program, 'u_legAmplitude', legs.map((leg) => leg.amplitude));
  setVector(gl, program, 'u_legPhase', legs.map((leg) => leg.phase));
  setVector(gl, program, 'u_antennaPivotX', profile.antenna.pivotX);
  setVector(gl, program, 'u_antennaShape', [
    profile.antenna.pivotY,
    profile.antenna.startY,
    profile.antenna.endY,
    profile.antenna.amplitude
  ]);
  setVector(gl, program, 'u_antennaMotion', [profile.antenna.speed, profile.antenna.sidePhase]);
}

export class InsectMeshRenderer {
  constructor(canvas, options) {
    this.canvas = canvas;
    this.options = options;
    this.phase = 0;
    this.ready = false;
    this.canvas.style.backgroundImage = `url("${options.source}")`;
    void this.initialize();
  }

  async initialize() {
    try {
      const image = new Image();
      image.src = this.options.source;
      await image.decode();

      const scale = Math.min(1, this.options.maxSize / Math.max(image.naturalWidth, image.naturalHeight));
      this.canvas.width = Math.round(image.naturalWidth * scale);
      this.canvas.height = Math.round(image.naturalHeight * scale);

      const gl = this.canvas.getContext('webgl', {
        alpha: true,
        antialias: true,
        premultipliedAlpha: true
      });
      if (!gl) return;

      const program = createProgram(gl);
      const mesh = createMesh(this.options.mesh.columns, this.options.mesh.rows);
      const pointBuffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, pointBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, mesh.points, gl.STATIC_DRAW);
      const pointLocation = gl.getAttribLocation(program, 'a_point');
      gl.enableVertexAttribArray(pointLocation);
      gl.vertexAttribPointer(pointLocation, 2, gl.FLOAT, false, 0, 0);

      const indexBuffer = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indexBuffer);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.indices, gl.STATIC_DRAW);

      const texture = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

      gl.useProgram(program);
      gl.uniform1i(gl.getUniformLocation(program, 'u_texture'), 0);
      gl.uniform1f(gl.getUniformLocation(program, 'u_aspect'), image.naturalWidth / image.naturalHeight);
      setDeformation(gl, program, this.options.deformation);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

      this.gl = gl;
      this.program = program;
      this.phaseLocation = gl.getUniformLocation(program, 'u_phase');
      this.indexCount = mesh.indices.length;
      this.ready = true;
      this.canvas.style.backgroundImage = 'none';
      this.draw();
    } catch (error) {
      console.error('Mesh renderer unavailable; using the static sprite.', error);
    }
  }

  setPhase(phase) {
    this.phase = phase;
    if (this.ready) this.draw();
  }

  draw() {
    const gl = this.gl;
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(this.program);
    gl.uniform1f(this.phaseLocation, this.phase);
    gl.drawElements(gl.TRIANGLES, this.indexCount, gl.UNSIGNED_SHORT, 0);
  }
}
