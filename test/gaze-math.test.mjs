import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createPointMedianFilter, createSmoother, extractGazeFeature, filterStableFeatures,
  fitCalibration, medianFeature, predictGaze
} from '../web/gaze-math.js';

function setEye(landmarks, corners, lids, iris, center, horizontal, width = .2, height = .04) {
  const vertical = { x: -horizontal.y, y: horizontal.x };
  landmarks[corners[0]] = { x: center.x - horizontal.x * width / 2, y: center.y - horizontal.y * width / 2 };
  landmarks[corners[1]] = { x: center.x + horizontal.x * width / 2, y: center.y + horizontal.y * width / 2 };
  landmarks[lids[0]] = { x: center.x - vertical.x * height / 2, y: center.y - vertical.y * height / 2 };
  landmarks[lids[1]] = { x: center.x + vertical.x * height / 2, y: center.y + vertical.y * height / 2 };
  iris.forEach((index) => { landmarks[index] = { ...center }; });
}

function feature(x, y, jitter = 0, headYaw = 0, headPitch = .25) {
  const leftX = x + jitter, leftY = y - jitter / 2, rightX = x - jitter / 2, rightY = y + jitter;
  return { leftX, leftY, rightX, rightY, x: (leftX + rightX) / 2, y: (leftY + rightY) / 2, openness: .2, headYaw, headPitch };
}

test('eye-local coordinates stay centered when the face is rolled', () => {
  const landmarks = Array.from({ length: 478 }, () => ({ x: 0, y: 0 }));
  const length = Math.hypot(2, 1), horizontal = { x: 2 / length, y: 1 / length };
  setEye(landmarks, [33, 133], [159, 145], [468, 469, 470, 471, 472], { x: .3, y: .42 }, horizontal);
  setEye(landmarks, [362, 263], [386, 374], [473, 474, 475, 476, 477], { x: .7, y: .52 }, horizontal);
  landmarks[234] = { x: .1, y: .35 }; landmarks[454] = { x: .9, y: .55 }; landmarks[1] = { x: .48, y: .67 };

  const result = extractGazeFeature(landmarks);
  assert.ok(Math.abs(result.x - .5) < 1e-9);
  assert.ok(Math.abs(result.y - .5) < 1e-9);
  assert.ok(result.openness > .19 && result.openness < .21);
  assert.ok(Number.isFinite(result.headYaw));
  assert.ok(Number.isFinite(result.headPitch));
});

test('multi-sample calibration fits binocular, nonlinear, and head-pose features', () => {
  const samples = [];
  for (const x of [.1, .5, .9]) for (const y of [.12, .5, .88]) for (let frame = 0; frame < 10; frame += 1) {
    const jitter = (frame % 5 - 2) * .0015;
    const headYaw = (frame % 3 - 1) * .008;
    samples.push({ feature: feature(x, y, jitter, headYaw), target: { x, y } });
  }
  const model = fitCalibration(samples);
  const point = predictGaze(model, feature(.3, .72));
  assert.ok(model.rmse < .03);
  assert.ok(Math.abs(point.x - .3) < .025);
  assert.ok(Math.abs(point.y - .72) < .025);
});

test('stable-sample filtering removes blinks and large gaze outliers', () => {
  const values = Array.from({ length: 24 }, (_, index) => feature(.5, .5, (index % 3 - 1) * .002));
  values.push(feature(.95, .05), { ...feature(.5, .5), openness: .03 });
  const stable = filterStableFeatures(values);
  assert.ok(stable.length >= 20);
  assert.ok(stable.every((item) => item.openness >= .1 && item.x < .6));
  assert.equal(medianFeature(stable).x, .5);
});

test('median and adaptive smoothing suppress one-frame spikes without blocking saccades', () => {
  const medianFilter = createPointMedianFilter(5);
  [.5, .5, .95, .5, .5].forEach((x) => medianFilter.next({ x, y: .5 }));
  assert.deepEqual(medianFilter.next({ x: .5, y: .5 }), { x: .5, y: .5 });

  const smoother = createSmoother({ minAlpha: .08, maxAlpha: .5, speedGain: 3, deadZone: .004 });
  assert.deepEqual(smoother.next({ x: .5, y: .5 }), { x: .5, y: .5 });
  assert.deepEqual(smoother.next({ x: .502, y: .501 }), { x: .5, y: .5 });
  assert.ok(smoother.next({ x: .9, y: .5 }).x >= .69);
});
