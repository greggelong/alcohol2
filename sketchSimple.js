let bridge;
let simEnabled = true;
let cam;
let camReady = false;

const drops = [];
const MAX_DROPS = 320;
const SENSOR_MIN = 0;
const SENSOR_MAX = 1026;

function setup() {
  createCanvas(windowWidth, windowHeight);
  pixelDensity(1);
  background(0);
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

  spawnBurst(520);
}

function draw() {
  // Subtle trail decay so paths read without clogging the frame
  background(0, 26);

  if (!bridge.isConnected && simEnabled) {
    const t = millis() * 0.001;
    const simVal = constrain(420 + sin(t * 0.9) * 280 + cos(t * 0.35) * 120, SENSOR_MIN, SENSOR_MAX);
    bridge.setSimulatedValues([Math.round(simVal), 0, 0]);
  } else {
    bridge.updateSmoothing();
  }

  const name0 = bridge.names[0];
  const mq3Val =
    name0 && typeof bridge.smooth[name0] === "number"
      ? bridge.smooth[name0]
      : 300;

  // Higher MQ-3 reading -> larger bubbles
  const norm = constrain(map(mq3Val, 150, 750, 0, 1), 0, 1);
  const bubbleSize = map(norm, 0, 1, 10, min(width, height) * 0.22);

  spawnBurst(mq3Val);

  for (let i = drops.length - 1; i >= 0; i--) {
    const d = drops[i];
    d.vy += 0.3;
    d.x += d.vx;
    d.y += d.vy;
    d.life -= 1;

    drawDrop(d, bubbleSize);

    if (d.life <= 0 || d.y > height + bubbleSize) {
      drops.splice(i, 1);
    }
  }

  drawReadout(mq3Val, bubbleSize);
}

function spawnBurst(mq3Val) {
  if (drops.length >= MAX_DROPS) return;

  const originX = width * 0.5;
  const originY = 56;
  const count = mq3Val > 500 ? 4 : 2;

  for (let i = 0; i < count; i++) {
    if (drops.length >= MAX_DROPS) break;
    const angle = random(PI * 0.15, PI * 0.85);
    const speed = random(1.2, 4.2);
    drops.push({
      x: originX + random(-45, 45),
      y: originY + random(-10, 20),
      vx: cos(angle) * speed * (random() < 0.5 ? -1 : 1),
      vy: -sin(angle) * speed * 0.5,
      life: 160,
      maxLife: 160,
    });
  }
}

function drawDrop(d, diameter) {
  let col = color(180, 210, 235);

  if (camReady && cam.width > 0 && cam.height > 0) {
    // Sample mirrored horizontal position just like width - position.x in Processing
    const srcX = constrain(
      floor(map(width - d.x, 0, width, 0, cam.width - 1)),
      0,
      cam.width - 1
    );
    const srcY = constrain(
      floor(map(d.y, 0, height, 0, cam.height - 1)),
      0,
      cam.height - 1
    );
    const px = cam.get(srcX, srcY);
    if (px && px.length >= 3) {
      col = color(px[0], px[1], px[2]);
    }
  }

  const alphaScale = constrain(d.life / d.maxLife, 0, 1);
  fill(red(col), green(col), blue(col), 215 * alphaScale);
  ellipse(width - d.x, d.y, diameter, diameter);
}

function drawReadout(val, diameter) {
  push();
  fill(0, 170);
  rect(10, height - 34, 270, 24);
  fill(235, 226, 208);
  textFont("monospace");
  textSize(12);
  text(
    `${bridge.names[0] || "mq3"}: ${val.toFixed(0)}  size: ${diameter.toFixed(0)}px`,
    16,
    height - 18
  );
  pop();
}

function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
  background(0);
}