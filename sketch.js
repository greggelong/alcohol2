let bridge;
let simEnabled = true;
let cam;
let camReady = false;

let rotationEnabled = true;
let rotationSpeedScale = 1.0;
let wavePulseEnabled = true;
let soundEnabled = true;

let spinPhase1 = 0;
let spinPhase2 = 0;
let lastMillis = 0;

let wasHigh = false;
let fortuneIndex = 0;
let fortuneUntil = 0;
let activeHighIntensity = 0;

let oscLead = null;
let oscHarm = null;
let oscPad = null;
let envLead = null;
let envHarm = null;
let envPad = null;
let filterNode = null;
let reverbNode = null;
let flourishTimers = [];
let audioReady = false;

const SENSOR_MIN = 0;
const SENSOR_MAX = 1026;
const BASELINE_VAL = 240;
const HIGH_THRESHOLD = 680;
const FORTUNE_HOLD_MS = 8000;

const PHRASE_INTERVALS = [0, 2, 4, 7, 9, 11, 14, 16, 19];
const RESOLVE_INTERVALS = [7, 12, 14, 4];

const FORTUNES = [
  {
    zh: "杯底邀明月，银笺折作双影。",
    en: "CUP TO MOON. SILVER FOLDS TWICE.",
  },
  {
    zh: "醉眼看重镜，一折天地倾。",
    en: "TIPSY EYES. DOUBLE MIRRORS.",
  },
  {
    zh: "酒入清辉里，折角照醒人。",
    en: "WINE IN MOONLIGHT. FOLDED SILVER.",
  },
  {
    zh: "半盏春风起，镜中千树摇。",
    en: "HALF A CUP. TREES SWAY IN GLASS.",
  },
  {
    zh: "对影成三叠，银锋转未休。",
    en: "THREE FOLDS OF SHADOW SPINNING.",
  },
  {
    zh: "莫笑行步错，折纸亦成舟。",
    en: "CROOKED STEP. PAPER FLOATS ON.",
  },
  // From Li Bai's 《将进酒》 (Jiang Jin Jiu) — 7-character lines split at the comma
  {
    zh: "人生得意须尽欢，莫使金樽空对月。",
    en: "SEIZE JOY IN LIFE. NEVER LEAVE THE CUP EMPTY TO THE MOON.",
  },
  {
    zh: "天生我材必有用，千金散尽还复来。",
    en: "BORN WITH PURPOSE. SPENT GOLD ALWAYS RETURNS.",
  },
  {
    zh: "烹羊宰牛且为乐，会须一饮三百杯。",
    en: "FEAST FOR THE MOMENT. DRINK THREE HUNDRED CUPS.",
  },
  {
    zh: "岑夫子，丹丘生，将进酒，杯莫停。",
    en: "OLD FRIENDS, RAISE THE WINE. DO NOT STOP THE CUP.",
  },
  {
    zh: "钟鼓馔玉不足贵，但愿长醉不复醒。",
    en: "RICHES MEAN NOTHING. STAY DRUNK AND NEVER WAKE.",
  },
  {
    zh: "古来圣贤皆寂寞，惟有饮者留其名。",
    en: "SAINTS FADE INTO SILENCE. ONLY DRINKERS LEAVE A NAME.",
  },
  {
    zh: "五花马，千金裘，呼儿将出换美酒。",
    en: "TRADE FINE HORSES AND FURS FOR GOOD WINE.",
  },
  {
    zh: "与尔同销万古愁。",
    en: "DISSOLVE TEN THOUSAND YEARS OF SORROW TOGETHER.",
  },

  // Classical-style mirror, silver & folding fortunes
  {
    zh: "银屏照影千重浪，一息吹开万里云。",
    en: "SILVER MIRRORS A THOUSAND WAVES. ONE BREATH PARTS THE CLOUDS.",
  },
  {
    zh: "醉里乾坤随镜转，醒时风月入怀来。",
    en: "DRUNK, THE UNIVERSE SPINS. SOBER, MOONLIGHT ENTERS.",
  },
  {
    zh: "折纸成舟浮碧海，举杯邀影共徘徊。",
    en: "FOLDED PAPER FLOATS THE SEA. SHADOWS WANDER TOGETHER.",
  },
  {
    zh: "莫问前程多少路，且看银镜几回圆。",
    en: "ASK NOT THE ROAD AHEAD. WATCH SILVER TURN FULL.",
  },
];

function setup() {
  createCanvas(windowWidth, windowHeight);
  pixelDensity(1);
  imageMode(CENTER);
  lastMillis = millis();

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

  cam = createCapture(
    VIDEO,
    {
      flipped: true,
      audio: false,
    },
    () => {
      camReady = true;
    },
  );
  cam.size(320, 240);
  cam.hide();

  initSound();
}

function initSound() {
  if (typeof p5 === "undefined" || typeof p5.Oscillator === "undefined") {
    return;
  }

  try {
    oscLead = new p5.Oscillator("sine");
    oscHarm = new p5.Oscillator("triangle");
    oscPad = new p5.Oscillator("sine");

    envLead = new p5.Envelope();
    envHarm = new p5.Envelope();
    envPad = new p5.Envelope();

    envLead.setADSR(0.14, 1.1, 0.55, 3.8);
    envLead.setRange(0.15, 0);

    envHarm.setADSR(0.22, 1.25, 0.45, 4.2);
    envHarm.setRange(0.065, 0);

    envPad.setADSR(0.45, 1.4, 0.6, 4.8);
    envPad.setRange(0.095, 0);

    oscLead.amp(envLead);
    oscHarm.amp(envHarm);
    oscPad.amp(envPad);

    if (typeof p5.LowPass !== "undefined") {
      filterNode = new p5.LowPass();
      filterNode.freq(1250);
      filterNode.res(1.4);

      oscLead.disconnect();
      oscHarm.disconnect();
      oscPad.disconnect();

      oscLead.connect(filterNode);
      oscHarm.connect(filterNode);
      oscPad.connect(filterNode);
      filterNode.amp(1);
    }

    if (typeof p5.Reverb !== "undefined") {
      reverbNode = new p5.Reverb();
      if (filterNode) {
        reverbNode.process(filterNode, 3.6, 2.2);
      } else {
        reverbNode.process(oscLead, 3.6, 2.2);
        reverbNode.process(oscHarm, 3.6, 2.2);
        reverbNode.process(oscPad, 3.6, 2.2);
      }
      reverbNode.amp(0.75);
    }

    oscLead.freq(293.66);
    oscHarm.freq(440.0);
    oscPad.freq(146.83);

    oscLead.start();
    oscHarm.start();
    oscPad.start();
    audioReady = true;
  } catch (err) {
    audioReady = false;
  }
}

function clearFlourishTimers() {
  for (let i = 0; i < flourishTimers.length; i++) {
    clearTimeout(flourishTimers[i]);
  }
  flourishTimers = [];
}

function buildRandomFlourishPhrase(highIntensity) {
  const noteCount = floor(random(5, 8));
  const phrase = [];
  let prevSemi = null;

  for (let i = 0; i < noteCount; i++) {
    let candidate;
    if (i === noteCount - 1) {
      candidate = random(RESOLVE_INTERVALS);
    } else {
      candidate = random(PHRASE_INTERVALS);
      if (candidate === prevSemi) {
        candidate = random(PHRASE_INTERVALS);
      }
    }
    prevSemi = candidate;

    const baseGap = random(260, 440) * (1.08 - highIntensity * 0.16);
    const stepMs = i === 0 ? 0 : round(baseGap);
    phrase.push({ semi: candidate, stepMs });
  }

  return phrase;
}

function triggerDrunkenFlourish(highIntensity) {
  if (!soundEnabled) return;

  if (!audioReady) {
    initSound();
  }

  try {
    if (getAudioContext && getAudioContext().state !== "running") {
      userStartAudio();
    }
  } catch (err) {
    // Ignore until gesture unlocks audio
  }

  if (
    !audioReady ||
    !oscLead ||
    !oscHarm ||
    !oscPad ||
    !envLead ||
    !envHarm ||
    !envPad
  ) {
    return;
  }

  clearFlourishTimers();

  const rootShiftSemis = random([-2, 0, 2, 5, 7]);
  const rootFreq =
    293.66 * Math.pow(2, rootShiftSemis / 12) * (1 + highIntensity * 0.05);

  const phrase = buildRandomFlourishPhrase(highIntensity);

  if (filterNode) {
    filterNode.freq(1050 + random(0, 350) + highIntensity * 850, 0.35);
  }

  oscPad.freq(rootFreq * 0.5, 0.25);
  envPad.play(oscPad, 0, 0.55);

  let elapsedMs = 0;
  phrase.forEach((step, idx) => {
    elapsedMs += step.stepMs;
    const timerId = setTimeout(() => {
      if (!soundEnabled || !oscLead || !oscHarm || !envLead || !envHarm) return;

      const noteFreq = rootFreq * Math.pow(2, step.semi / 12);
      const shimmerRatio = idx % 2 === 0 ? 2.0 : 1.5;
      const shimmerFreq = noteFreq * (shimmerRatio + random(-0.004, 0.004));

      oscLead.freq(noteFreq, 0.1);
      oscHarm.freq(shimmerFreq, 0.14);

      envLead.play(oscLead, 0, 0.45);
      envHarm.play(oscHarm, 0, 0.35);
    }, elapsedMs);
    flourishTimers.push(timerId);
  });
}

function draw() {
  background(0);

  const now = millis();
  const dt = min((now - lastMillis) * 0.001, 0.1);
  lastMillis = now;

  if (!bridge.isConnected && simEnabled) {
    const t = now * 0.001;
    const surge = pow(max(0, sin(t * 0.42)), 5);
    const simVal = constrain(
      BASELINE_VAL + sin(t * 0.85) * 80 + surge * 740,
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
      : BASELINE_VAL;
  const mq3Val = constrain(rawVal, SENSOR_MIN, SENSOR_MAX);

  const isHigh = mq3Val >= HIGH_THRESHOLD;
  const highIntensity = isHigh
    ? constrain(map(mq3Val, HIGH_THRESHOLD, SENSOR_MAX, 0.3, 1), 0.3, 1)
    : 0;

  if (isHigh) {
    activeHighIntensity = max(activeHighIntensity, highIntensity);
    fortuneUntil = now + FORTUNE_HOLD_MS;

    if (!wasHigh) {
      fortuneIndex = (fortuneIndex + 1) % FORTUNES.length;
      triggerDrunkenFlourish(highIntensity);
    }
  } else {
    activeHighIntensity *= 0.94;
  }
  wasHigh = isHigh;

  const showFortune = now < fortuneUntil;
  const remainingMs = max(0, fortuneUntil - now);
  const fadeNorm = showFortune ? constrain(remainingMs / 1300, 0, 1) : 0;

  if (!camReady || cam.width === 0 || cam.height === 0) {
    if (showFortune) drawFortune(activeHighIntensity, fadeNorm);
    drawAlcoholMeter(mq3Val, isHigh);
    drawReadout(mq3Val, isHigh, highIntensity, showFortune);
    return;
  }

  drawFortuneTellerKaleidoscope(now * 0.001, dt, isHigh, highIntensity);

  if (showFortune) {
    drawFortune(activeHighIntensity, fadeNorm);
  }

  drawAlcoholMeter(mq3Val, isHigh);
  drawReadout(mq3Val, isHigh, highIntensity, showFortune);
}

function drawWedgeRing(
  segments,
  radius,
  angleOffset,
  mirrorMode,
  imgW,
  imgH,
  driftX,
  driftY,
  tintCol,
  alpha,
) {
  const step = TWO_PI / segments;

  for (let i = 0; i < segments; i++) {
    const a0 = angleOffset + i * step;
    const a1 = a0 + step;
    const isOdd = i % 2 === 1;

    push();
    translate(width * 0.5, height * 0.5);

    drawingContext.save();
    drawingContext.beginPath();
    drawingContext.moveTo(0, 0);
    drawingContext.arc(0, 0, radius, a0, a1);
    drawingContext.closePath();
    drawingContext.clip();

    rotate((a0 + a1) * 0.5);
    if (isOdd) {
      if (mirrorMode === "x") scale(-1, 1);
      else scale(1, -1);
    }

    tint(tintCol[0], tintCol[1], tintCol[2], alpha);
    image(cam, driftX, driftY, imgW, imgH);
    drawingContext.restore();
    pop();
  }
}

function drawFortuneTellerKaleidoscope(t, dt, isHigh, highIntensity) {
  const fullRadius = dist(0, 0, width * 0.5, height * 0.5) * 1.25;
  const aspect = cam.height / cam.width;

  const pulseOsc = wavePulseEnabled ? sin(t * 2.4) * 0.14 * highIntensity : 0;
  const scaleFactor = 1.26 - highIntensity * 0.34 + pulseOsc;

  const baseW = fullRadius * scaleFactor;
  const baseH = baseW * aspect;

  const activeSpin = isHigh && rotationEnabled ? rotationSpeedScale : 0;
  const angVel1 = (0.65 + highIntensity * 2.5) * activeSpin;
  const angVel2 = -(0.95 + highIntensity * 3.2) * activeSpin;

  spinPhase1 += angVel1 * dt;
  spinPhase2 += angVel2 * dt;

  const driftMag = min(width, height) * (highIntensity * 0.28);
  const dx1 = wavePulseEnabled
    ? cos(t * 1.6) * driftMag
    : highIntensity * driftMag;
  const dy1 = wavePulseEnabled
    ? sin(t * 1.3) * driftMag
    : highIntensity * driftMag * 0.6;

  const dx2 = wavePulseEnabled
    ? -cos(t * 1.9 + 0.8) * driftMag * 1.15
    : -highIntensity * driftMag;
  const dy2 = wavePulseEnabled
    ? -sin(t * 1.5 + 1.2) * driftMag * 1.15
    : -highIntensity * driftMag * 0.6;

  drawWedgeRing(
    8,
    fullRadius,
    spinPhase1,
    "y",
    baseW,
    baseH,
    dx1,
    dy1,
    [245, 248, 255],
    245,
  );

  if (isHigh) {
    const secondAlpha = 120 + highIntensity * 125;
    drawWedgeRing(
      12,
      fullRadius * (0.78 + highIntensity * 0.32),
      spinPhase2,
      "x",
      baseW * (0.86 + highIntensity * 0.2),
      baseH * (0.86 + highIntensity * 0.2),
      dx2,
      dy2,
      [255, 195, 165],
      secondAlpha,
    );
  }
}

function fitTextSize(str, fontFamily, maxW, startSz, minSz = 18) {
  textFont(fontFamily);
  let sz = startSz;
  textSize(sz);
  while (sz > minSz && textWidth(str) > maxW) {
    sz -= 2;
    textSize(sz);
  }
  return sz;
}

function drawFortune(intensity, fadeNorm) {
  const f = FORTUNES[fortuneIndex % FORTUNES.length];
  const alpha = (240 + intensity * 15) * fadeNorm;
  if (alpha <= 1) return;

  const maxW = width * 0.9;
  const zhFont = "sans-serif";
  const enFont = "monospace";

  const zhSize = fitTextSize(
    f.zh,
    zhFont,
    maxW,
    min(width * 0.08, height * 0.14, 120),
    22,
  );
  const enSize = fitTextSize(
    f.en,
    enFont,
    maxW,
    min(width * 0.055, height * 0.09, 80),
    18,
  );

  const gap = max(20, min(zhSize, enSize) * 0.5);
  const zhY = height * 0.5 - gap * 0.5 - zhSize * 0.35;
  const enY = height * 0.5 + gap * 0.5 + enSize * 0.35;

  push();
  noStroke();
  fill(255, alpha);
  textAlign(CENTER, CENTER);

  textFont(zhFont);
  textSize(zhSize);
  text(f.zh, width * 0.5, zhY);

  textFont(enFont);
  textSize(enSize);
  text(f.en, width * 0.5, enY);
  pop();
}

function drawAlcoholMeter(val, isHigh) {
  const numStr = val.toFixed(0);
  const meterSize = constrain(min(width * 0.065, height * 0.1, 92), 32, 92);

  push();
  noStroke();
  textFont("monospace");
  textStyle(BOLD);
  textAlign(RIGHT, TOP);
  textSize(meterSize);

  fill(isHigh ? color(255, 245, 210) : color(255, 255, 255));
  text(numStr, width - 24, 18);

  textSize(max(12, round(meterSize * 0.22)));
  fill(isHigh ? color(255, 210, 175, 230) : color(220, 225, 235, 190));
  text(isHigh ? "MQ-3 HIGH" : "MQ-3", width - 24, 18 + meterSize * 1.02);
  pop();
}

function keyPressed() {
  const activeTag = document.activeElement && document.activeElement.tagName;
  if (activeTag === "INPUT" || activeTag === "TEXTAREA") return;

  if (key === "r" || key === "R" || key === " ") {
    rotationEnabled = !rotationEnabled;
    return false;
  }

  if (key === "b" || key === "B") {
    wavePulseEnabled = !wavePulseEnabled;
  }

  if (key === "f" || key === "F") {
    fortuneIndex = (fortuneIndex + 1) % FORTUNES.length;
    fortuneUntil = millis() + FORTUNE_HOLD_MS;
    activeHighIntensity = max(activeHighIntensity, 0.5);
  }

  if (key === "s" || key === "S") {
    soundEnabled = !soundEnabled;
    if (!soundEnabled) clearFlourishTimers();
  }

  if (key === "u" || key === "U") {
    triggerDrunkenFlourish(0.65);
  }

  if (key === "[" || key === "-") {
    rotationEnabled = true;
    rotationSpeedScale = max(0, Number((rotationSpeedScale - 0.2).toFixed(2)));
    if (rotationSpeedScale === 0) rotationEnabled = false;
  }

  if (key === "]" || key === "=" || key === "+") {
    rotationEnabled = true;
    rotationSpeedScale = min(
      4.0,
      Number((rotationSpeedScale + 0.2).toFixed(2)),
    );
  }
}

function drawReadout(val, isHigh, highIntensity, showFortune) {
  push();
  noStroke();
  fill(0, 175);
  rect(10, height - 34, 540, 24);
  fill(isHigh ? color(255, 150, 110) : color(235, 226, 208));
  textFont("monospace");
  textSize(12);
  const rotState = rotationEnabled
    ? `${rotationSpeedScale.toFixed(1)}x`
    : "OFF";
  const waveState = wavePulseEnabled ? "ON" : "HOLD";
  const sndState = soundEnabled ? "ON" : "MUTE";
  const highTag = isHigh
    ? `HIGH ${(highIntensity * 100).toFixed(0)}%`
    : showFortune
      ? "FORTUNE HOLD"
      : "LOCKED";
  text(
    `mq3: ${val.toFixed(0)}  [${highTag}]  rot: ${rotState}  wave: ${waveState}  snd: ${sndState}  [R/B/F/S/U]`,
    16,
    height - 18,
  );
  pop();
}

function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
}
