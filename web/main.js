import { FaceLandmarker, FilesetResolver } from './vendor/mediapipe/vision_bundle.mjs';
import { createPointMedianFilter, createSmoother, extractGazeFeature, filterStableFeatures, fitCalibration, predictGaze } from './gaze-math.js';

const MODEL_URL = new URL('./models/face_landmarker.task', import.meta.url).href;
const WASM_URL = new URL('./vendor/mediapipe/wasm', import.meta.url).href;
const CALIBRATION_KEY = 'gaze.calibration.v2';
const TARGETS = [
  { x: .1, y: .13 }, { x: .5, y: .13 }, { x: .9, y: .13 },
  { x: .1, y: .5 }, { x: .5, y: .5 }, { x: .9, y: .5 },
  { x: .1, y: .87 }, { x: .5, y: .87 }, { x: .9, y: .87 }
];
const EYE_CONTOURS = [[33, 160, 158, 133, 153, 144], [362, 385, 387, 263, 373, 380]];
const IRIS_POINTS = [[468, 469, 470, 471, 472], [473, 474, 475, 476, 477]];
const $ = (selector) => document.querySelector(selector);
const ui = {
  video: $('#camera'), canvas: $('#landmarks'), empty: $('#empty-state'), hint: $('#tracking-hint'), cameraToggle: $('#camera-toggle'),
  cameraSelect: $('#camera-select'), cameraLabel: $('#camera-label'), livePill: $('#live-pill'), statusOrbit: $('#status-orbit'),
  statusMain: $('#status-main'), statusSub: $('#status-sub'), fps: $('#fps'), eyeOpen: $('#eye-open'), quality: $('#quality'),
  calibrate: $('#calibrate'), overlayToggle: $('#overlay-toggle'), gazeCursor: $('#gaze-cursor'), calibrationOverlay: $('#calibration-overlay'),
  calibrationTarget: $('#calibration-target'), calibrationStep: $('#calibration-step'), calibrationBar: $('#calibration-bar'),
  calibrationSession: $('#calibration-session'), calibrationDots: [...document.querySelectorAll('#calibration-dots i')],
  calibrationTitle: $('#calibration-title'), calibrationDetail: $('#calibration-detail'), calibrationMessage: $('.calibration-message'),
  calibrationResult: $('#calibration-result'), resultMark: $('#result-mark'), resultTitle: $('#result-title'), resultDetail: $('#result-detail'),
  resultQuality: $('#result-quality'), resultSamples: $('#result-samples'), resultError: $('#result-error'), finishCalibration: $('#finish-calibration'),
  cancelCalibration: $('#cancel-calibration'), toast: $('#toast')
};

let stream = null, landmarker = null, animationFrame = 0, lastVideoTime = -1, lastInferenceTime = 0;
let fpsFrames = 0, fpsStartedAt = performance.now(), currentFeature = null, calibrationRun = null, showLandmarks = true;
let calibration = loadCalibration();
const medianFilter = createPointMedianFilter(5);
const smoother = createSmoother({ minAlpha: .07, maxAlpha: .5, speedGain: 3, deadZone: .0035 });

function loadCalibration() {
  try {
    const value = JSON.parse(localStorage.getItem(CALIBRATION_KEY));
    return value?.version === 2 && Array.isArray(value.weightsX) && Array.isArray(value.weightsY) ? value : null;
  } catch { return null; }
}

function setState(state, detail) {
  const states = {
    idle: ['待机', '启动摄像头以开始'], loading: ['正在准备', '加载本地视觉模型'], searching: ['寻找眼睛', '请正对摄像头'],
    tracking: ['追踪中', '双眼关键点已锁定'], error: ['无法启动', detail || '请检查摄像头权限']
  };
  const [title, subtitle] = states[state];
  ui.statusMain.textContent = title; ui.statusSub.textContent = subtitle;
  ui.statusOrbit.classList.toggle('tracking', state === 'tracking');
  ui.hint.hidden = !stream || state === 'tracking';
}

function showToast(message) {
  ui.toast.textContent = message; ui.toast.hidden = false;
  clearTimeout(showToast.timeout); showToast.timeout = setTimeout(() => { ui.toast.hidden = true; }, 4200);
}

async function createLandmarker() {
  if (landmarker) return;
  const vision = await FilesetResolver.forVisionTasks(WASM_URL);
  landmarker = await FaceLandmarker.createFromOptions(vision, {
    baseOptions: { modelAssetPath: MODEL_URL, delegate: 'CPU' }, runningMode: 'VIDEO', numFaces: 1,
    minFaceDetectionConfidence: .55, minFacePresenceConfidence: .55, minTrackingConfidence: .55
  });
}

async function listCameras() {
  const devices = (await navigator.mediaDevices.enumerateDevices()).filter((device) => device.kind === 'videoinput');
  const selected = ui.cameraSelect.value;
  ui.cameraSelect.replaceChildren(...devices.map((device, index) => {
    const option = document.createElement('option'); option.value = device.deviceId; option.textContent = device.label || `摄像头 ${index + 1}`; return option;
  }));
  if (devices.some((device) => device.deviceId === selected)) ui.cameraSelect.value = selected;
  ui.cameraSelect.disabled = devices.length < 2;
  ui.cameraLabel.textContent = devices.find((device) => device.deviceId === ui.cameraSelect.value)?.label || devices[0]?.label || '默认摄像头';
}

async function startCamera(deviceId = '') {
  if (!navigator.mediaDevices?.getUserMedia) { setState('error', '当前系统 WebView 不支持摄像头访问'); return; }
  setState('loading'); ui.cameraToggle.disabled = true;
  try {
    await createLandmarker();
    stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: {
      deviceId: deviceId ? { exact: deviceId } : undefined, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 }
    }});
    ui.video.srcObject = stream; await ui.video.play(); await listCameras(); ui.empty.hidden = true;
    ui.livePill.classList.add('is-live'); ui.livePill.querySelector('span').textContent = 'LIVE';
    ui.cameraToggle.classList.add('is-stop'); ui.cameraToggle.querySelector('span:last-child').textContent = '停止追踪';
    ui.calibrate.disabled = false; setState('searching'); lastVideoTime = -1; fpsFrames = 0; fpsStartedAt = performance.now();
    animationFrame = requestAnimationFrame(processFrame);
  } catch (error) {
    stopCamera(); setState('error', cameraErrorMessage(error)); showToast(cameraErrorMessage(error));
  } finally { ui.cameraToggle.disabled = false; }
}

function cameraErrorMessage(error) {
  if (error?.name === 'NotAllowedError') return '摄像头权限被拒绝，请在系统设置中允许后重试';
  if (error?.name === 'NotFoundError') return '没有检测到可用摄像头';
  if (error?.name === 'NotReadableError') return '摄像头正被其他应用占用';
  return error?.message || '摄像头启动失败';
}

function stopCamera() {
  cancelAnimationFrame(animationFrame); stream?.getTracks().forEach((track) => track.stop()); stream = null; ui.video.srcObject = null;
  ui.empty.hidden = false; ui.livePill.classList.remove('is-live'); ui.livePill.querySelector('span').textContent = 'OFFLINE';
  ui.cameraToggle.classList.remove('is-stop'); ui.cameraToggle.querySelector('span:last-child').textContent = '启动追踪'; ui.calibrate.disabled = true;
  ui.gazeCursor.hidden = true; ui.fps.textContent = '—'; ui.eyeOpen.textContent = '—'; currentFeature = null; medianFilter.reset(); smoother.reset();
  setState('idle'); clearCanvas(); cancelCalibration();
}

function clearCanvas() { ui.canvas.getContext('2d').clearRect(0, 0, ui.canvas.width, ui.canvas.height); }

function drawLandmarks(points) {
  const width = ui.video.videoWidth, height = ui.video.videoHeight;
  if (ui.canvas.width !== width || ui.canvas.height !== height) { ui.canvas.width = width; ui.canvas.height = height; }
  const context = ui.canvas.getContext('2d'); context.clearRect(0, 0, width, height); if (!showLandmarks) return;
  context.strokeStyle = 'rgba(199, 240, 75, .86)'; context.fillStyle = '#c7f04b'; context.lineWidth = Math.max(1.5, width / 640);
  for (const contour of EYE_CONTOURS) {
    context.beginPath(); contour.forEach((index, position) => {
      const point = points[index]; if (position === 0) context.moveTo(point.x * width, point.y * height); else context.lineTo(point.x * width, point.y * height);
    }); context.closePath(); context.stroke();
  }
  for (const iris of IRIS_POINTS) for (const index of iris) {
    const point = points[index]; context.beginPath(); context.arc(point.x * width, point.y * height, 2.3, 0, Math.PI * 2); context.fill();
  }
}

function updateFps(now) {
  fpsFrames += 1; const elapsed = now - fpsStartedAt;
  if (elapsed >= 800) { ui.fps.textContent = Math.round(fpsFrames * 1000 / elapsed); fpsFrames = 0; fpsStartedAt = now; }
}

function processFrame(now) {
  if (!stream) return;
  if (ui.video.readyState >= 2 && ui.video.currentTime !== lastVideoTime && now - lastInferenceTime >= 30) {
    lastVideoTime = ui.video.currentTime; lastInferenceTime = now;
    const points = landmarker.detectForVideo(ui.video, now).faceLandmarks?.[0];
    if (points) {
      currentFeature = extractGazeFeature(points); drawLandmarks(points);
      if (currentFeature) {
        setState('tracking'); ui.eyeOpen.textContent = currentFeature.openness < .11 ? '闭合' : '正常';
        updateGazeCursor(currentFeature); collectCalibrationFrame(currentFeature);
      }
    } else { currentFeature = null; setState('searching'); ui.gazeCursor.hidden = true; clearCanvas(); }
    updateFps(now);
  }
  animationFrame = requestAnimationFrame(processFrame);
}

function updateGazeCursor(feature) {
  if (calibrationRun || feature.openness < .11) { ui.gazeCursor.hidden = true; return; }
  const predicted = predictGaze(calibration, feature); if (!predicted) { ui.gazeCursor.hidden = true; return; }
  const point = smoother.next(medianFilter.next(predicted)); ui.gazeCursor.hidden = false;
  ui.gazeCursor.style.left = `${point.x * innerWidth}px`; ui.gazeCursor.style.top = `${point.y * innerHeight}px`;
}

function startCalibration() {
  if (!stream || !currentFeature) { showToast('请先正对摄像头，等待双眼被识别'); return; }
  if (calibrationRun?.advanceTimer) clearTimeout(calibrationRun.advanceTimer);
  calibrationRun = { index: 0, frames: [], samples: [], startedAt: performance.now(), phase: 'settling' };
  ui.calibrationDots.forEach((dot, index) => { dot.dataset.index = index + 1; dot.className = ''; });
  ui.calibrationResult.hidden = true; ui.calibrationSession.hidden = false; ui.calibrationOverlay.hidden = false;
  positionCalibrationTarget();
}

function positionCalibrationTarget() {
  const target = TARGETS[calibrationRun.index]; ui.calibrationTarget.style.left = `${target.x * 100}%`; ui.calibrationTarget.style.top = `${target.y * 100}%`;
  ui.calibrationTarget.classList.remove('is-complete'); ui.calibrationMessage.classList.remove('success');
  ui.calibrationStep.textContent = `第 ${calibrationRun.index + 1} 点 / 共 ${TARGETS.length} 点`;
  ui.calibrationBar.style.width = `${calibrationRun.index / TARGETS.length * 100}%`;
  ui.calibrationDots.forEach((dot, index) => {
    dot.classList.toggle('complete', index < calibrationRun.index);
    dot.classList.toggle('current', index === calibrationRun.index);
  });
  ui.calibrationTitle.textContent = `将视线移到第 ${calibrationRun.index + 1} 个目标点`;
  ui.calibrationDetail.textContent = '保持头部不动，目标稳定后会自动采样';
  calibrationRun.frames = []; calibrationRun.phase = 'settling'; calibrationRun.startedAt = performance.now();
}

function collectCalibrationFrame(feature) {
  if (!calibrationRun || ['advancing', 'result'].includes(calibrationRun.phase)) return;
  if (feature.openness < .11) {
    ui.calibrationTitle.textContent = '请睁开眼睛继续校准'; ui.calibrationDetail.textContent = '检测到眨眼，采样已暂时停止'; return;
  }
  if (performance.now() - calibrationRun.startedAt < 650) return;
  calibrationRun.phase = 'collecting';
  calibrationRun.frames.push({ ...feature });
  const pointProgress = Math.round(Math.min(1, calibrationRun.frames.length / 30) * 100);
  ui.calibrationTitle.textContent = `保持注视 · 正在采样 ${pointProgress}%`;
  ui.calibrationDetail.textContent = `第 ${calibrationRun.index + 1} 个点正在采集稳定眼部特征`;
  ui.calibrationBar.style.width = `${(calibrationRun.index + Math.min(1, calibrationRun.frames.length / 30)) / TARGETS.length * 100}%`;
  if (calibrationRun.frames.length < 30) return;
  const stable = filterStableFeatures(calibrationRun.frames);
  if (stable.length < 14) {
    ui.calibrationTitle.textContent = '当前点采样无效，正在重试';
    ui.calibrationDetail.textContent = '请保持头部和视线稳定，不需要点击任何按钮';
    calibrationRun.frames = []; calibrationRun.phase = 'settling'; calibrationRun.startedAt = performance.now(); return;
  }
  const target = TARGETS[calibrationRun.index];
  calibrationRun.samples.push(...stable.map((sample) => ({ feature: sample, target })));
  calibrationRun.phase = 'advancing'; ui.calibrationTarget.classList.add('is-complete'); ui.calibrationMessage.classList.add('success');
  ui.calibrationDots[calibrationRun.index].classList.add('complete');
  ui.calibrationTitle.textContent = `第 ${calibrationRun.index + 1} 个点采集成功`;
  ui.calibrationDetail.textContent = calibrationRun.index === TARGETS.length - 1 ? '正在计算最终校准结果…' : '很好，即将移动到下一个目标点';
  ui.calibrationBar.style.width = `${(calibrationRun.index + 1) / TARGETS.length * 100}%`;
  calibrationRun.advanceTimer = setTimeout(() => {
    calibrationRun.index += 1;
    if (calibrationRun.index < TARGETS.length) positionCalibrationTarget(); else finishCalibration();
  }, 650);
}

function finishCalibration() {
  const model = fitCalibration(calibrationRun.samples);
  const sampleCount = calibrationRun.samples.length;
  if (!model || model.rmse > .18) { showCalibrationResult(false, model, sampleCount); return; }
  calibration = model; localStorage.setItem(CALIBRATION_KEY, JSON.stringify(model));
  const quality = model.rmse <= .075 ? '优秀' : model.rmse <= .12 ? '良好' : '一般';
  ui.quality.textContent = quality; ui.calibrate.innerHTML = '重新九点校准 <span>→</span>';
  medianFilter.reset(); smoother.reset(); showCalibrationResult(true, model, sampleCount);
}

function showCalibrationResult(passed, model, sampleCount) {
  calibrationRun.phase = 'result'; ui.calibrationSession.hidden = true; ui.calibrationResult.hidden = false;
  ui.calibrationResult.classList.toggle('failed', !passed); ui.calibrationResult.dataset.passed = String(passed);
  ui.resultMark.textContent = passed ? '✓' : '!'; ui.resultTitle.textContent = passed ? '校准成功' : '校准未通过';
  ui.resultDetail.textContent = passed ? '9 个目标点全部完成，视线映射已经建立。' : '本次数据误差较大，请保持光线和头部稳定后重新校准。';
  ui.resultQuality.textContent = passed ? (model.rmse <= .075 ? '优秀' : model.rmse <= .12 ? '良好' : '一般') : '未通过';
  ui.resultSamples.textContent = sampleCount; ui.resultError.textContent = model ? `${(model.rmse * 100).toFixed(1)}%` : '—';
  ui.finishCalibration.textContent = passed ? '开始使用' : '重新校准';
}

function cancelCalibration() {
  if (calibrationRun?.advanceTimer) clearTimeout(calibrationRun.advanceTimer);
  calibrationRun = null; ui.calibrationOverlay.hidden = true; ui.calibrationSession.hidden = false; ui.calibrationResult.hidden = true;
}

ui.cameraToggle.addEventListener('click', () => stream ? stopCamera() : startCamera(ui.cameraSelect.value));
ui.cameraSelect.addEventListener('change', async () => { const deviceId = ui.cameraSelect.value; stopCamera(); await startCamera(deviceId); });
ui.calibrate.addEventListener('click', startCalibration); ui.cancelCalibration.addEventListener('click', cancelCalibration);
ui.finishCalibration.addEventListener('click', () => ui.calibrationResult.dataset.passed === 'true' ? cancelCalibration() : startCalibration());
ui.overlayToggle.addEventListener('click', () => {
  showLandmarks = !showLandmarks; ui.overlayToggle.setAttribute('aria-pressed', String(showLandmarks));
  if (!showLandmarks) clearCanvas();
});
addEventListener('beforeunload', () => { stopCamera(); landmarker?.close(); });
if (calibration) ui.quality.textContent = calibration.rmse <= .075 ? '优秀' : calibration.rmse <= .12 ? '良好' : '一般';
