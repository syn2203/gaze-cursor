const EYES = [
  { corners: [33, 133], lids: [159, 145], iris: [468, 469, 470, 471, 472] },
  { corners: [362, 263], lids: [386, 374], iris: [473, 474, 475, 476, 477] }
];
const FEATURE_KEYS = ['leftX', 'leftY', 'rightX', 'rightY', 'headYaw', 'headPitch'];

export function clamp(value, min = 0, max = 1) {
  return Math.min(max, Math.max(min, value));
}

function pointAverage(points) {
  return points.reduce((sum, point) => ({ x: sum.x + point.x, y: sum.y + point.y }), { x: 0, y: 0 });
}

function average(points) {
  const total = pointAverage(points);
  return { x: total.x / points.length, y: total.y / points.length };
}

function dot(a, b) {
  return a.x * b.x + a.y * b.y;
}

function subtract(a, b) {
  return { x: a.x - b.x, y: a.y - b.y };
}

function eyeFeature(landmarks, definition) {
  const corners = definition.corners.map((index) => landmarks[index]);
  const [top, bottom] = definition.lids.map((index) => landmarks[index]);
  const irisPoints = definition.iris.map((index) => landmarks[index]);
  if ([...corners, top, bottom, ...irisPoints].some((point) => !point)) return null;
  const pupil = average(irisPoints);

  const [left, right] = corners[0].x < corners[1].x ? corners : [corners[1], corners[0]];
  const cornerVector = subtract(right, left);
  const width = Math.hypot(cornerVector.x, cornerVector.y);
  if (width < .001) return null;
  const horizontal = { x: cornerVector.x / width, y: cornerVector.y / width };
  let vertical = { x: -horizontal.y, y: horizontal.x };
  if (dot(subtract(bottom, top), vertical) < 0) vertical = { x: -vertical.x, y: -vertical.y };
  const lidHeight = dot(subtract(bottom, top), vertical);
  if (lidHeight < .0001) return null;

  return {
    x: dot(subtract(pupil, left), horizontal) / width,
    y: dot(subtract(pupil, top), vertical) / lidHeight,
    openness: lidHeight / width,
    center: average(corners),
    horizontal,
    vertical
  };
}

export function extractGazeFeature(landmarks) {
  if (!Array.isArray(landmarks) || landmarks.length < 478) return null;
  const eyes = EYES.map((definition) => eyeFeature(landmarks, definition));
  if (eyes.some((eye) => !eye)) return null;

  const faceLeft = landmarks[234], faceRight = landmarks[454], nose = landmarks[1];
  if (!faceLeft || !faceRight || !nose) return null;
  const faceVector = subtract(faceRight, faceLeft);
  const faceWidth = Math.hypot(faceVector.x, faceVector.y);
  if (faceWidth < .01) return null;
  const faceHorizontal = { x: faceVector.x / faceWidth, y: faceVector.y / faceWidth };
  let faceVertical = { x: -faceHorizontal.y, y: faceHorizontal.x };
  const eyeCenter = average(eyes.map((eye) => eye.center));
  if (dot(subtract(nose, eyeCenter), faceVertical) < 0) faceVertical = { x: -faceVertical.x, y: -faceVertical.y };
  const faceCenter = average([faceLeft, faceRight]);
  const leftX = eyes[0].x, leftY = eyes[0].y, rightX = eyes[1].x, rightY = eyes[1].y;

  return {
    leftX, leftY, rightX, rightY,
    x: (leftX + rightX) / 2,
    y: (leftY + rightY) / 2,
    openness: (eyes[0].openness + eyes[1].openness) / 2,
    headYaw: dot(subtract(nose, faceCenter), faceHorizontal) / faceWidth,
    headPitch: dot(subtract(nose, eyeCenter), faceVertical) / faceWidth
  };
}

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

export function medianFeature(features) {
  if (!features.length) return null;
  const keys = Object.keys(features[0]).filter((key) => features.every((feature) => Number.isFinite(feature[key])));
  return Object.fromEntries(keys.map((key) => [key, median(features.map((feature) => feature[key]))]));
}

export function filterStableFeatures(features) {
  const valid = features.filter((feature) => feature && feature.openness >= .1);
  if (valid.length < 5) return [];
  const limits = Object.fromEntries(FEATURE_KEYS.map((key) => {
    const center = median(valid.map((feature) => feature[key]));
    const deviation = median(valid.map((feature) => Math.abs(feature[key] - center)));
    const floor = key.startsWith('head') ? .012 : .035;
    return [key, { center, radius: Math.max(floor, deviation * 3.5) }];
  }));
  return valid.filter((feature) => FEATURE_KEYS.every((key) => Math.abs(feature[key] - limits[key].center) <= limits[key].radius));
}

function rawBasis(feature) {
  return [
    feature.leftX, feature.leftY, feature.rightX, feature.rightY,
    feature.x * feature.y, feature.x * feature.x, feature.y * feature.y,
    feature.headYaw, feature.headPitch
  ];
}

function solveLinear(matrix, vector) {
  const size = vector.length;
  const rows = matrix.map((row, index) => [...row, vector[index]]);
  for (let pivot = 0; pivot < size; pivot += 1) {
    let best = pivot;
    for (let row = pivot + 1; row < size; row += 1) if (Math.abs(rows[row][pivot]) > Math.abs(rows[best][pivot])) best = row;
    [rows[pivot], rows[best]] = [rows[best], rows[pivot]];
    if (Math.abs(rows[pivot][pivot]) < 1e-10) return null;
    const divisor = rows[pivot][pivot];
    for (let column = pivot; column <= size; column += 1) rows[pivot][column] /= divisor;
    for (let row = 0; row < size; row += 1) {
      if (row === pivot) continue;
      const factor = rows[row][pivot];
      for (let column = pivot; column <= size; column += 1) rows[row][column] -= factor * rows[pivot][column];
    }
  }
  return rows.map((row) => row[size]);
}

function normalizedBasis(feature, means, scales) {
  return [...rawBasis(feature).map((value, index) => (value - means[index]) / scales[index]), 1];
}

export function fitCalibration(samples, ridge = .35) {
  if (!Array.isArray(samples) || samples.length < 20) return null;
  const rawRows = samples.map((sample) => rawBasis(sample.feature));
  if (rawRows.some((row) => row.some((value) => !Number.isFinite(value)))) return null;
  const means = rawRows[0].map((_, index) => rawRows.reduce((sum, row) => sum + row[index], 0) / rawRows.length);
  const scales = means.map((mean, index) => {
    const variance = rawRows.reduce((sum, row) => sum + (row[index] - mean) ** 2, 0) / rawRows.length;
    return Math.max(Math.sqrt(variance), 1e-4);
  });
  const rows = samples.map((sample) => normalizedBasis(sample.feature, means, scales));
  const size = rows[0].length;
  const normal = Array.from({ length: size }, () => Array(size).fill(0));
  const targetX = Array(size).fill(0), targetY = Array(size).fill(0);
  rows.forEach((row, sampleIndex) => {
    for (let i = 0; i < size; i += 1) {
      targetX[i] += row[i] * samples[sampleIndex].target.x;
      targetY[i] += row[i] * samples[sampleIndex].target.y;
      for (let j = 0; j < size; j += 1) normal[i][j] += row[i] * row[j];
    }
  });
  for (let index = 0; index < size - 1; index += 1) normal[index][index] += ridge;
  const weightsX = solveLinear(normal, targetX), weightsY = solveLinear(normal, targetY);
  if (!weightsX || !weightsY) return null;
  const model = { version: 2, means, scales, weightsX, weightsY };
  const squaredError = samples.reduce((sum, sample) => {
    const point = predictGaze(model, sample.feature, false);
    return sum + (point.x - sample.target.x) ** 2 + (point.y - sample.target.y) ** 2;
  }, 0);
  model.rmse = Math.sqrt(squaredError / samples.length);
  return model;
}

export function predictGaze(model, feature, shouldClamp = true) {
  if (model?.version !== 2 || !feature) return null;
  const basis = normalizedBasis(feature, model.means, model.scales);
  const dotWeights = (weights) => weights.reduce((sum, weight, index) => sum + weight * basis[index], 0);
  const point = { x: dotWeights(model.weightsX), y: dotWeights(model.weightsY) };
  return shouldClamp ? { x: clamp(point.x), y: clamp(point.y) } : point;
}

export function createPointMedianFilter(size = 5) {
  let points = [];
  return {
    next(point) {
      points.push(point);
      if (points.length > size) points.shift();
      return { x: median(points.map((item) => item.x)), y: median(points.map((item) => item.y)) };
    },
    reset() { points = []; }
  };
}

export function createSmoother(options = {}) {
  const fixedAlpha = typeof options === 'number' ? options : null;
  const settings = typeof options === 'number' ? {} : options;
  const minAlpha = settings.minAlpha ?? .08, maxAlpha = settings.maxAlpha ?? .48;
  const speedGain = settings.speedGain ?? 2.8, deadZone = settings.deadZone ?? .004;
  let value = null;
  return {
    next(point) {
      if (!value) { value = { ...point }; return value; }
      const distance = Math.hypot(point.x - value.x, point.y - value.y);
      if (distance <= deadZone) return value;
      const alpha = fixedAlpha ?? clamp(minAlpha + distance * speedGain, minAlpha, maxAlpha);
      value = { x: value.x + (point.x - value.x) * alpha, y: value.y + (point.y - value.y) * alpha };
      return value;
    },
    reset() { value = null; }
  };
}
