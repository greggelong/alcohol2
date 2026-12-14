let bridge;
let simEnabled = true;
let cam;
let camReady = false;

const SENSOR_MIN = 0;
const SENSOR_MAX = 1026;
const HIGH_THRESHOLD = 680; // Adjust to where your MQ-3 spikes on alcohol

function setup() {
  createCanvas(windowWidth, windowHeight);
  pixelDensity(1);
  imageMode(CENTER);

  bridge = new SerialBridge({
    board: "Arduino Uno R3",
    baudRate: 9600,
    names: ["mq3", "sensor1", "sensor2"],
    smoothing: 0.14,
  });

  window.initSerialUI(bridge, {
    toggleSim: () => {
      simEnabled = !simEnabled;
      return simEnabled;
    },
  });

  cam = createCapture(VIDEO, () => {
    camReady = true;
  });
  cam.size(320, 240);
  cam.hide();
}

function draw() {
  background(0);

  if (!bridge.isConnected && simEnabled) {
    const t = millis() * 0.001;
    const surge = pow(max(0, sin(t * 0.45)), 3);
    const simVal = constrain(
      240 + sin(t * 0.9) * 120 + surge * 640,
      SENSOR_MIN,
      SENSOR_MAX,
    );
    bridge.setSimulatedValues([Math.round(simVal), 0, 0]);
  } else {
    bridge.updateSmoothing();
  }

  const name0 = bridge.names[0];
  const rawVal =
    name0 && typeof bridge.smooth[name0] === "number"
      ? bridge.smooth[name0]
      : 220;
  const mq3Val = constrain(rawVal, SENSOR_MIN, SENSOR_MAX);

  // 0 = clear single mirror image, 1 = pronounced double/triple vision
  const diplopia = constrain(map(mq3Val, 220, 780, 0, 1), 0, 1);
  const spike = constrain(map(mq3Val, HIGH_THRESHOLD, SENSOR_MAX, 0, 1), 0, 1);

  if (!camReady || cam.width === 0 || cam.height === 0) {
    drawReadout(mq3Val, diplopia, spike);
    return;
  }

  const baseScale = max(width / cam.width, height / cam.height);
  const drawW = cam.width * baseScale;
  const drawH = cam.height * baseScale;
  const cx = width * 0.5;
  const cy = height * 0.5;
  const t = millis() * 0.001;

  // Eye-convergence drift: pulls apart and tries to re-align on a slow cycle
  const attemptAlign = 0.55 + 0.45 * cos(t * (0.9 + spike * 1.4));
  const maxSplitX = width * (0.015 + diplopia * 0.11 + spike * 0.06);
  const maxSplitY = height * (0.005 + diplopia * 0.032 + spike * 0.025);

  const offsetX = maxSplitX * attemptAlign;
  const offsetY = maxSplitY * sin(t * 0.7 + 0.6) * (0.3 + diplopia * 0.7);
  const tilt = sin(t * 0.55) * (0.004 + diplopia * 0.024);

  // Primary mirrored layer
  drawMirroredCam(cx, cy, drawW, drawH, -tilt, 255, 255, 255, 255);

  // Second ghosted eye layer (separates as MQ-3 rises)
  if (diplopia > 0.01) {
    const ghostAlpha = 45 + diplopia * 135 + spike * 35;
    drawMirroredCam(
      cx + offsetX,
      cy + offsetY,
      drawW * (1 + diplopia * 0.02),
      drawH * (1 + diplopia * 0.02),
      tilt,
      255,
      215,
      195,
      ghostAlpha,
    );
  }

  // Third fainter ghost layer at high MQ-3 / spikes
  if (diplopia > 0.35 || spike > 0.05) {
    const thirdAlpha = constrain((diplopia - 0.35) * 140 + spike * 90, 0, 165);
    drawMirroredCam(
      cx - offsetX * 0.75,
      cy - offsetY * 1.2,
      drawW * (1 - diplopia * 0.015),
      drawH * (1 - diplopia * 0.015),
      -tilt * 1.4,
      195,
      225,
      255,
      thirdAlpha,
    );
  }

  drawReadout(mq3Val, diplopia, spike);
}

function drawMirroredCam(x, y, w, h, rot, r, g, b, alpha) {
  push();
  translate(x, y);
  rotate(rot);
  // Mirror horizontally so the camera behaves like a real mirror
  scale(-1, 1);
  tint(r, g, b, alpha);
  image(cam, 0, 0, w, h);
  pop();
}

function drawReadout(val, diplopia, spike) {
  push();
  noStroke();
  fill(0, 165);
  rect(10, height - 34, 320, 24);
  fill(spike > 0.15 ? color(255, 165, 130) : color(235, 226, 208));
  textFont("monospace");
  textSize(12);
  text(
    `${bridge.names[0] || "mq3"}: ${val.toFixed(0)}  split: ${(diplopia * 100).toFixed(0)}%`,
    16,
    height - 18,
  );
  pop();
}

function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
}
