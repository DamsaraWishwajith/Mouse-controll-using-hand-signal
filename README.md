# AeroGlide – Hand‑Gesture Controlled Mouse

> **AeroGlide** is a premium, ultra‑stylish web‑based mouse controller that lets you move the cursor, click, right‑click, drag, and scroll **using only your hand**.

---

## ✨ Features

- **Zero‑setup sandbox** – just open `index.html` in any modern browser (HTTPS or `localhost` required for webcam access).
- **Real‑world desktop control** – optional Python WebSocket bridge (`bridge.py`) forwards gestures to macOS using `pyautogui`.
- **Hand‑gesture vocabulary**
  | Gesture | Hand signal | Action |
  |---|---|---|
  | ☝️ Move cursor | Index finger up | Smooth cursor movement |
  | 🤏 Left click / drag | Pinch index + thumb | Mouse left‑button down / drag |
  | 🖐️ Right click | Pinch middle + thumb | Context‑menu click |
  | 🤘 Scroll | Pinch ring + thumb + vertical hand motion | Vertical scroll |
  | ✊ Pause | Closed fist | Suspend tracking |
- **Exponential smoothing** for buttery‑smooth cursor motion.
- **Customizable UI** – sensitivity, smoothing, pinch‑threshold sliders.
- **Glass‑morphic, neon‑glow UI** with animated scan lines, floating bubbles, and micro‑interactions.
- **Live sandbox** – pop bubbles, drag panels, click action buttons – all inside the browser.

---

## 📦 Getting Started (Sandbox Only)

1. **Open the UI**
   ```
   open /Users/itmartx/Downloads/Mouse\ contoll/index.html
   ```
   *Or double‑click the file in Finder.*

2. **Allow camera access** when the browser prompts.

3. **Move your hand** in front of the webcam – the hand skeleton will appear.

4. **Use the gestures** listed above to control the neon cursor and interact with the sandbox.

> No installation, no dependencies – just HTML + CSS + JS.

---

## 🖥️ Desktop Bridge (Full System Control)

If you want the hand gestures to move the **real macOS cursor**, follow these steps:

### 1️⃣ Install the bridge dependencies
```bash
# Open a terminal in the project directory
cd "/Users/itmartx/Downloads/Mouse controll"
python3 -m venv .venv   # optional isolated env
source .venv/bin/activate
pip install --upgrade pip
pip install pyautogui websockets
```

### 2️⃣ Run the bridge server
```bash
python bridge.py
```
You should see a log similar to:
```
[12:34:56] INFO Screen resolution: 2560 x 1600
[12:34:56] INFO AeroGlide Bridge starting on ws://localhost:8080
```
The server will stay running until you press **Ctrl‑C**.

### 3️⃣ Connect from the UI
- In the **Desktop Bridge** panel of the web UI, enter `localhost:8080` (default) and toggle the switch **ON**.
- The status badge turns **green** and a log entry confirms the connection.

### 4️⃣ Control the system
- Move your hand → cursor moves.
- Pinch index+thumb → left‑click (holds for drag).
- Pinch middle+thumb → right‑click.
- Pinch ring+thumb + vertical motion → scroll.
- Closed fist → pauses tracking.

### 5️⃣ Safety & Failsafe
- **Failsafe**: moving the mouse to the **top‑left screen corner** instantly aborts the bridge (PyAutoGUI default).
- Press **Ctrl‑C** in the terminal to stop the server.

---

## 📐 Customisation

- **Sensitivity** – how fast the cursor moves. (Slider 0.5 × – 3 ×)
- **Smoothing** – exponential moving‑average factor (0.05 – 0.9). Lower values = smoother but slightly laggy.
- **Pinch Threshold** – distance (0‑1) for detecting a pinch. Adjust if the bridge is too sensitive.
- UI colours are defined in `styles.css` under `:root` – feel free to tweak the HSL/hex values.

---

## 🛠️ Development

- All source files live in the **`Mouse controll/`** folder.
- **HTML** – `index.html`
- **CSS** – `styles.css` (glass‑morphic dark theme)
- **JS** – `app.js` (MediaPipe + UI & bridge client)
- **Python Bridge** – `bridge.py`

Open any file in your editor to modify. The UI hot‑loads changes on refresh.

---

## 🐞 Troubleshooting

| Issue | Cause | Fix |
|---|---|---|
| **Camera permission denied** | Browser blocked webcam | Allow camera in browser settings and reload the page |
| **No hand detection** | Poor lighting or webcam out of frame | Increase ambient light and keep hand within view |
| **Bridge won’t connect** | Bridge not running or wrong URL | Verify `python bridge.py` is running and the URL matches (default `localhost:8080`) |
| **Unexpected cursor jumps** | Sensitivity too high or smoothing too low | Reduce sensitivity or increase smoothing in Settings |
| **Bridge crashes** | Missing `pyautogui` on macOS | Ensure Xcode command‑line tools are installed (`xcode-select --install`) |

---

## 📜 License

This project is provided **as‑is** for educational purposes. Feel free to fork, remix, and use it in personal projects.

---

## 🙏 Acknowledgements

- **MediaPipe Hands** – Google’s hand‑tracking library (MIT License).
- **PyAutoGUI** – Cross‑platform GUI automation for Python.
- **Neon UI inspiration** – cyber‑punk design trends, glass‑morphism, and micro‑animations.

Enjoy the future of touch‑free interaction! 🚀
