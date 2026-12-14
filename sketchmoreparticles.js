let bridge;
let simEnabled = true;
let cam;
let camReady = false;

const SENSOR_MIN = 0;
const SENSOR_MAX = 1026;
const HIGH_THRESHOLD = 680; // Adjust to where your MQ-3 spikes on alcohol

const COLS = 64;
const ROWS = 48;
const particles = [];

let burstEnergy = 0;
let prevHigh = false;

function setup() {
  createCanvas(windowWidth, windowHeight);
  pixelDensity(1);
  noStroke();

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
  cam.size(160, 120);
  cam.hide();

  initParticles();
}

function initParticles() {
  particles.length = 0;
  for (let gy = 0; gy < ROWS; gy++) {
    for (let gx = 0; gx < COLS; gx++) {
      const nx = (gx + 0.5) / COLS; // 0..1 across canvas
      const ny = (gy + 0.5) / ROWS; // 0..1 down canvas

      // Random 3D-like burst direction
      const theta = random(TWO_PI);
      const phi = random(-PI * 0.45, PI * 0.45);
      const dirX = cos(theta) * cos(phi);
      const dirY = sin(phi) * 1.15 + sin(theta) * 0.35;
      const dirZ = sin(theta) * cos(phi);

      particles.push({
        nx,
        ny,
        x: nx * width,
        y: ny * height,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        dirX,
        dirY,
        dirZ,
        seed: random(1000),
        baseSize: random(3.5, 8.5),
      });
    }
  }
}

function draw() {
  background(0, 42);

  if (!bridge.isConnected && simEnabled) {
    // Simulates baseline drift + periodic high-alcohol spikes
    const t = millis() * 0.001;
    const pulse = pow(max(0, sin(t * 0.55)), 4);
    const simVal = constrain(
      260 + sin(t * 1.1) * 140 + pulse * 620,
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
      : 250;
  const mq3Val = constrain(rawVal, SENSOR_MIN, SENSOR_MAX);

  const levelNorm = constrain(map(mq3Val, 150, 850, 0, 1), 0, 1);
  const isHigh = mq3Val >= HIGH_THRESHOLD;

  // Sudden explosion impulse when crossing into high alcohol levels
  if (isHigh && !prevHigh) {
    burstEnergy = 1.0;
    triggerExplosion(mq3Val);
  } else if (isHigh) {
    burstEnergy = max(burstEnergy, 0.75);
    if (random() < 0.25) triggerExplosion(mq3Val);
  } else {
    burstEnergy *= 0.92;
  }
  prevHigh = isHigh;

  if (camReady && cam.width > 0 && cam.height > 0) {
    cam.loadPixels();
  }

  const t = millis() * 0.001;
  const cx = width * 0.5;
  const cy = height * 0.5;
  const minDim = min(width, height);

  for (let i = 0; i < particles.length; i++) {
    const p = particles[i];

    // Target scattered position from home grid + multi-directional flow
    const scatterDist = minDim * (0.04 + levelNorm * 0.48 + burstEnergy * 0.55);
    const swirlX = sin(t * 1.4 + p.seed) * (18 + levelNorm * 95);
    const swirlY = cos(t * 1.2 + p.seed * 1.3) * (18 + levelNorm * 95);

    const homeX = p.nx * width;
    const homeY = p.ny * height;

    const targetX = homeX + p.dirX * scatterDist + swirlX;
    const targetY = homeY + p.dirY * scatterDist + swirlY;

    // Spring back gently when low, fly outward when high/exploding
    const pull = isHigh ? 0.015 : 0.065;
    p.vx = (p.vx + (targetX - p.x) * pull) * 0.86;
    p.vy = (p.vy + (targetY - p.y) * pull) * 0.86;
    p.vz = (p.vz + (levelNorm * 1.6 + burstEnergy * 4.2 - p.z) * 0.05) * 0.88;

    p.x += p.vx;
    p.y += p.vy;
    p.z = constrain(p.z + p.vz, -1.2, 4.5);

    // Perspective projection around center so outward bursts feel volumetric
    const persp = 1.0 + p.z * 0.28;
    const drawX = cx + (p.x - cx) * persp;
    const drawY = cy + (p.y - cy) * persp;

    // Sample mirrored webcam pixel at the particle's home position
    let r = 220;
    let g = 210;
    let b = 195;

    if (camReady && cam.pixels && cam.pixels.length >= 4) {
      // Mirror horizontally: right side of canvas reads left side of webcam
      const camX = constrain(
        floor((1.0 - p.nx) * (cam.width - 1)),
        0,
        cam.width - 1,
      );
      const camY = constrain(floor(p.ny * (cam.height - 1)), 0, cam.height - 1);
      const idx = (camY * cam.width + camX) * 4;
      r = cam.pixels[idx];
      g = cam.pixels[idx + 1];
      b = cam.pixels[idx + 2];
    }

    // Sudden growth with higher MQ-3 and explosion spikes
    const sizeGrowth = 1.0 + levelNorm * 3.4 + pow(burstEnergy, 1.4) * 7.5;
    const sz = constrain(p.baseSize * sizeGrowth * persp, 2, 160);

    const alpha = isHigh ? 230 : 195;
    fill(r, g, b, alpha);
    circle(drawX, drawY, sz);
  }

  drawReadout(mq3Val, isHigh, burstEnergy);
}

function triggerExplosion(mq3Val) {
  const power = map(mq3Val, HIGH_THRESHOLD, SENSOR_MAX, 8, 22, true);
  const cx = width * 0.5;
  const cy = height * 0.5;

  for (let i = 0; i < particles.length; i++) {
    const p = particles[i];
    const dx = p.x - cx;
    const dy = p.y - cy;
    const len = max(1, sqrt(dx * dx + dy * dy));
    const radialX = dx / len;
    const radialY = dy / len;

    p.vx += (radialX * 0.75 + p.dirX * 0.65) * power * random(0.6, 1.4);
    p.vy += (radialY * 0.75 + p.dirY * 0.65) * power * random(0.6, 1.4);
    p.vz += random(1.5, 4.0);
  }
}

function drawReadout(val, isHigh, burst) {
  push();
  fill(0, 175);
  rect(10, height - 34, 330, 24);
  fill(isHigh ? color(255, 130, 90) : color(235, 226, 208));
  textFont("monospace");
  textSize(12);
  const stateTag = isHigh ? "SPIKE / BURST" : "DRIFT";
  text(
    `${bridge.names[0] || "mq3"}: ${val.toFixed(0)}  [${stateTag} ${(burst * 100).toFixed(0)}%]`,
    16,
    height - 18,
  );
  pop();
}

function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
  for (let i = 0; i < particles.length; i++) {
    particles[i].x = particles[i].nx * width;
    particles[i].y = particles[i].ny * height;
  }
}
