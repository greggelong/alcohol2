# Universal Web Serial + p5.js Bridge (Sensor Only)

A zero-dependency browser bridge that connects **Arduino Uno R3**, **Arduino Uno R4**, and **ESP32** microcontrollers directly to **p5.js** creative coding sketches using the **Web Serial API**—no local Node.js server, serial proxy app, or extra libraries required.

---

## Features

- **Board & Baud Rate Presets:** One-click presets for **ESP32** (`115200`), **Arduino Uno R3** (`9600`), and **Arduino Uno R4** (`115200`), plus custom baud rates.
- **Dynamic CSV-to-Variable Mapping:** Turns newline-terminated comma-separated serial lines (e.g., `512,840,120`) into named variables (`bridge.vars.<name>`) and exponentially smoothed values (`bridge.smooth.<name>`).
- **`.ino` Sketch Uploader:** Upload an Arduino or ESP32 `.ino` file in the browser to read its `Serial.begin(...)` baud rate, board hints, and `// @serial vars:` annotations (flashing firmware to the board still happens in the Arduino IDE).
- **JSON Preset Import & Export:** Save your board, baud rate, and variable names with **Save JSON** and reload them anytime with **Load JSON**.
- **Built-In Demo Simulation:** Includes a toggleable **Demo Sim** mode that generates smooth test waves when no board is connected so you can inspect the p5.js mappings right away.

---

## Repository Structure

```text
├── index.html        # UI toolbar, .ino parser, and JSON config import/export
├── serialBridge.js   # Reusable Web Serial + CSV + smoothing class
├── sketch.js         # Simplified 3-variable p5.js demo (circle, square, wave)
└── README.md         # Setup and deployment guide
```

---

## Firmware Format (`.ino` Sketches)

Flash your sketch to the board using the **Arduino IDE** (and close the Serial Monitor before connecting from the browser). Your firmware simply prints comma-separated values on a single newline-terminated line (`Serial.println(...)`).

Adding optional `// @board:` and `// @serial vars:` comments lets the web UI auto-fill the board, baud rate, and variable names when you upload the `.ino` file:

```cpp
// @board: Arduino Uno R4
// @serial vars: potA, potB, lightVal

void setup() {
  Serial.begin(115200);
}

void loop() {
  int potA = analogRead(A0);
  int potB = analogRead(A1);
  int lightVal = analogRead(A2);

  Serial.print(potA);
  Serial.print(",");
  Serial.print(potB);
  Serial.print(",");
  Serial.println(lightVal);

  delay(40);
}

```

For quick testing without wiring sensors yet, you can substitute `random(...)` values in your `.ino` loop before swapping in real `analogRead(...)`, `digitalRead(...)`, or sensor library calls.

---

## JSON Config Format

Clicking **Save JSON** downloads a preset file you can store in your repository or load later via **Load JSON**:

```json
{
  "board": "Arduino Uno R4",
  "baudRate": 115200,
  "variables": ["potA", "potB", "lightVal"],
  "smoothing": 0.14
}
```

---

## Simplified `sketch.js` Example

The included `sketch.js` reads the first three configured variable names (`bridge.names[0]`, `bridge.names[1]`, and `bridge.names[2]`) and maps each one to a distinct visual behavior:

- **First variable (`bridge.names[0]`):** Controls a **growing circle** on the left (diameter scales with the value).
- **Second variable (`bridge.names[1]`):** Controls a **rotating and scaling square** in the center (size and rotation angle respond to the value).
- **Third variable (`bridge.names[2]`):** Controls a **wave line** on the right (wave height changes with the value).

```javascript
function draw() {
  background(18, 16, 14);
  bridge.updateSmoothing();

  const name0 = bridge.names[0];
  const name1 = bridge.names[1];
  const name2 = bridge.names[2];

  const val0 =
    name0 && typeof bridge.smooth[name0] === "number"
      ? bridge.smooth[name0]
      : 0;
  const val1 =
    name1 && typeof bridge.smooth[name1] === "number"
      ? bridge.smooth[name1]
      : 0;
  const val2 =
    name2 && typeof bridge.smooth[name2] === "number"
      ? bridge.smooth[name2]
      : 0;

  const n0 = constrain(map(val0, 0, 1023, 0, 1), 0, 1);
  const n1 = constrain(map(val1, 0, 1023, 0, 1), 0, 1);
  const n2 = constrain(map(val2, 0, 1023, 0, 1), 0, 1);

  // n0 -> circle diameter, n1 -> square size & angle, n2 -> wave amplitude
}
```

Adjust the upper `map(...)` value (currently `1023`) if a sensor outputs a wider range—such as `TVOC` in `ppb`.

---

## Running Locally & Deploying to GitHub Pages

### 1. Run Locally (VS Code Live Server)

1. Open the repository folder in VS Code and click **Go Live** (or run `python3 -m http.server`).
2. Open the local URL in a Web Serial-compatible browser (**Google Chrome**, **Microsoft Edge**, or **Brave**; Safari and Firefox do not support Web Serial).
3. Close the Arduino IDE Serial Monitor so the serial port is free, upload your `.ino` file (optional), and click **Connect Serial**.

### 2. Deploy to GitHub Pages

1. Push `index.html`, `serialBridge.js`, `sketch.js`, and `README.md` to your GitHub repository (`main` branch).
2. On GitHub, open **Settings → Pages**.
3. Under **Build and deployment → Source**, select **Deploy from a branch**, choose `main` and `/ (root)`, and save.
4. Your site is served over HTTPS at `https://<your-username>.github.io/<repository-name>/`, where visitors can test **Demo Sim** immediately or connect a USB board in a supported browser.

```

```
