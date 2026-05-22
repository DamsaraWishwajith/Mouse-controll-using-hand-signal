#!/usr/bin/env python3
"""
AeroGlide — bridge.py
WebSocket server that receives hand gesture commands from the browser
and executes real macOS mouse actions via PyAutoGUI.

Usage:
    pip install pyautogui websockets
    python bridge.py

Then toggle "Desktop Bridge" ON in the AeroGlide web UI.
"""

import asyncio
import json
import logging
import sys
import pyautogui
import websockets

# ── Config ────────────────────────────────────────────────────
HOST = "localhost"
PORT = 8080
LOG_LEVEL = logging.INFO

# PyAutoGUI safety — move mouse to top-left corner to abort
pyautogui.FAILSAFE = True
# Remove default 0.1s pause between pyautogui calls for smooth movement
pyautogui.PAUSE = 0.0

# ── Logging ───────────────────────────────────────────────────
logging.basicConfig(
    level=LOG_LEVEL,
    format="%(asctime)s [%(levelname)s] %(message)s",
    datefmt="%H:%M:%S",
)
log = logging.getLogger("AeroGlide-Bridge")

# ── Screen dimensions ─────────────────────────────────────────
SCREEN_W, SCREEN_H = pyautogui.size()
log.info(f"Screen resolution: {SCREEN_W} x {SCREEN_H}")

# ── State ─────────────────────────────────────────────────────
last_x: float = 0.5
last_y: float = 0.5
is_pressing: bool = False   # tracks left-button hold for dragging


def norm_to_screen(nx: float, ny: float):
    """Convert 0.0-1.0 normalised coords to screen pixel coords."""
    x = int(max(0, min(SCREEN_W - 1, nx * SCREEN_W)))
    y = int(max(0, min(SCREEN_H - 1, ny * SCREEN_H)))
    return x, y


async def handle_client(websocket):
    global last_x, last_y, is_pressing

    client = websocket.remote_address
    log.info(f"Client connected: {client}")

    try:
        async for raw in websocket:
            try:
                msg = json.loads(raw)
            except json.JSONDecodeError:
                log.warning(f"Bad JSON: {raw[:80]}")
                continue

            cmd  = msg.get("type", "")
            nx   = float(msg.get("x", last_x))
            ny   = float(msg.get("y", last_y))
            px, py = norm_to_screen(nx, ny)

            if cmd == "move":
                # Smooth cursor movement — no click
                pyautogui.moveTo(px, py, duration=0, _pause=False)
                last_x, last_y = nx, ny

            elif cmd == "left_click":
                # Move then click (or hold if drag gesture)
                pyautogui.moveTo(px, py, duration=0, _pause=False)
                if not is_pressing:
                    pyautogui.mouseDown(button="left", _pause=False)
                    is_pressing = True
                last_x, last_y = nx, ny

            elif cmd == "left_release":
                if is_pressing:
                    pyautogui.mouseUp(button="left", _pause=False)
                    is_pressing = False

            elif cmd == "right_click":
                pyautogui.moveTo(px, py, duration=0, _pause=False)
                pyautogui.rightClick(_pause=False)
                log.info(f"Right-click @ ({px}, {py})")

            elif cmd == "scroll":
                delta = float(msg.get("delta", 0))
                # Positive delta = scroll down, negative = scroll up
                clicks = int(delta / 80)
                if clicks != 0:
                    pyautogui.scroll(-clicks, _pause=False)

            elif cmd == "ping":
                await websocket.send(json.dumps({"type": "pong"}))

            else:
                log.debug(f"Unknown command: {cmd}")

    except websockets.exceptions.ConnectionClosedOK:
        log.info(f"Client disconnected cleanly: {client}")
    except websockets.exceptions.ConnectionClosedError as e:
        log.warning(f"Client disconnected with error: {e}")
    except Exception as e:
        log.error(f"Unexpected error: {e}")
    finally:
        # Always release mouse on disconnect
        if is_pressing:
            pyautogui.mouseUp(button="left", _pause=False)
            is_pressing = False
        log.info(f"Cleaned up for: {client}")


async def main():
    log.info(f"AeroGlide Bridge starting on ws://{HOST}:{PORT}")
    log.info("Open AeroGlide in your browser and toggle 'Desktop Bridge' ON.")
    log.info("Move mouse to TOP-LEFT corner of screen to emergency-stop.")
    log.info("-" * 55)

    async with websockets.serve(handle_client, HOST, PORT):
        await asyncio.Future()   # run forever


if __name__ == "__main__":
    try:
        asyncio.run(main())
    except KeyboardInterrupt:
        log.info("Bridge stopped by user (Ctrl+C).")
        sys.exit(0)
