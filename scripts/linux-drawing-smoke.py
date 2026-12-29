#!/usr/bin/env python3
"""Linux drawing regression: real X11 pointer input vs captured screen pixels.

Requires an X11 desktop/window manager, python3-gi, Gdk 3, python3-pil and
libXtst/libXfixes. No SVG/DOM geometry API is used to locate or validate the stroke.
Each run uses its own project, preferences, D-Bus session and process group.
"""
import argparse
import ctypes as C
import ctypes.util
import json
import os
from pathlib import Path
import signal
import subprocess
import tempfile
import time

for name in ('GTK_PATH', 'GIO_MODULE_DIR', 'GTK_EXE_PREFIX', 'LD_LIBRARY_PATH', 'LD_PRELOAD'):
    if '/snap/' in os.environ.get(name, ''):
        os.environ.pop(name)

import gi

gi.require_version('Gdk', '3.0')
from gi.repository import Gdk
from PIL import Image

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--binary', type=Path, default=Path('src-tauri/target/release/notarium'))
parser.add_argument('--zooms', type=int, nargs='+', default=[85, 100, 130, 137])
parser.add_argument('--artifacts', type=Path)
args = parser.parse_args()
binary = args.binary.resolve()
artifacts = args.artifacts or Path(tempfile.mkdtemp(prefix='notarium-pointer-pixels-'))
artifacts.mkdir(parents=True, exist_ok=True)

x = C.CDLL(ctypes.util.find_library('X11'))
xt = C.CDLL(ctypes.util.find_library('Xtst'))
D, U, I = C.c_void_p, C.c_ulong, C.c_int
x.XOpenDisplay.argtypes = [C.c_char_p]
x.XOpenDisplay.restype = D
x.XDefaultScreen.argtypes = [D]
x.XDefaultScreen.restype = I
x.XDefaultRootWindow.argtypes = [D]
x.XDefaultRootWindow.restype = U
x.XInternAtom.argtypes = [D, C.c_char_p, I]
x.XInternAtom.restype = U
x.XGetWindowProperty.argtypes = [D, U, U, C.c_long, C.c_long, I, U, C.POINTER(U), C.POINTER(I), C.POINTER(U), C.POINTER(U), C.POINTER(C.POINTER(C.c_ubyte))]
x.XTranslateCoordinates.argtypes = [D, U, U, I, I, C.POINTER(I), C.POINTER(I), C.POINTER(U)]
x.XGetGeometry.argtypes = [D, U, C.POINTER(U), C.POINTER(I), C.POINTER(I), C.POINTER(C.c_uint), C.POINTER(C.c_uint), C.POINTER(C.c_uint), C.POINTER(C.c_uint)]
x.XQueryPointer.argtypes = [D, U, C.POINTER(U), C.POINTER(U), C.POINTER(I), C.POINTER(I), C.POINTER(I), C.POINTER(I), C.POINTER(C.c_uint)]
x.XFree.argtypes = [D]
x.XFlush.argtypes = [D]
x.XSync.argtypes = [D, I]
x.XKeysymToKeycode.argtypes = [D, U]
x.XKeysymToKeycode.restype = C.c_ubyte
error_handler = C.CFUNCTYPE(I, D, D)(lambda *_: 0)
x.XSetErrorHandler.argtypes = [C.CFUNCTYPE(I, D, D)]
x.XSetErrorHandler(error_handler)
display = x.XOpenDisplay(None)
assert display, 'An X11 display with a window manager is required'
root = x.XDefaultRootWindow(display)
screen = x.XDefaultScreen(display)
xt.XTestFakeMotionEvent.argtypes = [D, I, I, I, U]
xt.XTestFakeMotionEvent.restype = I
xt.XTestFakeButtonEvent.argtypes = [D, C.c_uint, I, U]
xt.XTestFakeButtonEvent.restype = I
xt.XTestFakeKeyEvent.argtypes = [D, C.c_uint, I, U]
xt.XTestFakeKeyEvent.restype = I


class CursorImage(C.Structure):
    _fields_ = [
        ('x', C.c_short), ('y', C.c_short),
        ('width', C.c_ushort), ('height', C.c_ushort),
        ('xhot', C.c_ushort), ('yhot', C.c_ushort),
        ('serial', U), ('pixels', C.POINTER(U)), ('atom', U), ('name', C.c_char_p),
    ]


fixes = C.CDLL('libXfixes.so.3')
fixes.XFixesGetCursorImage.argtypes = [D]
fixes.XFixesGetCursorImage.restype = C.POINTER(CursorImage)


def wait_for_canvas(window, start, zoom):
    # XSync confirms that X11 moved the pointer, not that WebKit has handled
    # pointerover. The pencil changes the toolbar hand to a canvas crosshair.
    left, top, _, _ = geometry(window)
    deadline = time.monotonic() + 10
    last = None
    while time.monotonic() < deadline:
        ptr = fixes.XFixesGetCursorImage(display)
        if ptr:
            try:
                c = ptr.contents
                name = c.name.decode(errors='replace') if c.name else ''
                pos = [c.x - left, c.y - top]
                last = {'name': name, 'position': pos, 'hotspot': [c.xhot, c.yhot]}
                # Some X11 themes supply an unnamed core-font crosshair.
                centered = abs(2 * c.xhot - c.width) <= 2 and abs(2 * c.yhot - c.height) <= 2
                if pos == list(start) and ('cross' in name or (not name and centered)):
                    return last
            finally:
                x.XFree(ptr)
        time.sleep(.02)
    raise AssertionError(f'No canvas crosshair at {start}, zoom {zoom}%, last cursor: {last}')


def atom(name):
    return x.XInternAtom(display, name.encode(), 0)


def prop(window, name):
    actual, fmt, count, after = U(), I(), U(), U()
    data = C.POINTER(C.c_ubyte)()
    x.XGetWindowProperty(display, window, atom(name), 0, 4096, 0, 0, C.byref(actual), C.byref(fmt), C.byref(count), C.byref(after), C.byref(data))
    if not data:
        return []
    result = list(C.cast(data, C.POINTER(U))[:count.value]) if fmt.value == 32 else C.string_at(data, count.value)
    x.XFree(data)
    return result


class Message(C.Structure):
    _fields_ = [('type', I), ('serial', U), ('send_event', I), ('display', D), ('window', U), ('message_type', U), ('format', I), ('data', C.c_long * 5)]


class Event(C.Union):
    _fields_ = [('client', Message), ('pad', C.c_long * 24)]


x.XSendEvent.argtypes = [D, U, I, C.c_long, C.POINTER(Event)]


def activate(window):
    event = Event()
    event.client.type, event.client.display, event.client.window = 33, display, window
    event.client.message_type, event.client.format, event.client.data[0] = atom('_NET_ACTIVE_WINDOW'), 32, 2
    x.XSendEvent(display, root, 0, (1 << 20) | (1 << 19), C.byref(event))
    x.XFlush(display)
    time.sleep(.3)


def geometry(window):
    r, a, b, child = U(), I(), I(), U()
    width, height, border, depth = (C.c_uint() for _ in range(4))
    x.XGetGeometry(display, window, C.byref(r), C.byref(a), C.byref(b), C.byref(width), C.byref(height), C.byref(border), C.byref(depth))
    x.XTranslateCoordinates(display, window, root, 0, 0, C.byref(a), C.byref(b), C.byref(child))
    return a.value, b.value, width.value, height.value


def capture(window, path):
    left, top, width, height = geometry(window)
    pix = Gdk.pixbuf_get_from_window(Gdk.get_default_root_window(), left, top, width, height)
    assert pix, 'Could not capture the application window'
    pix.savev(str(path), 'png', [], [])
    return Image.open(path).convert('RGB')


def motion(window, px, py):
    r, child, rx, ry, lx, ly, mask = U(), U(), I(), I(), I(), I(), C.c_uint()
    requested = [px, py]
    actual = None
    # XTest queues input. A single query may still observe the previous
    # position. Confirm each step before sending the next one.
    for _ in range(3):
        left, top, _, _ = geometry(window)
        destination = [round(left + px), round(top + py)]
        if not xt.XTestFakeMotionEvent(display, screen, *destination, 0):
            raise RuntimeError(f'XTest rejected motion to root coordinates {destination}')
        x.XSync(display, 0)
        deadline = time.monotonic() + .15
        while True:
            on_screen = x.XQueryPointer(
                display, root, C.byref(r), C.byref(child), C.byref(rx),
                C.byref(ry), C.byref(lx), C.byref(ly), C.byref(mask),
            )
            if on_screen:
                actual = [rx.value - left, ry.value - top]
                if all(abs(a - b) <= 1 for a, b in zip(actual, requested)):
                    return actual
            if time.monotonic() >= deadline:
                break
            time.sleep(.01)
    raise AssertionError(
        f'X11 pointer injection did not reach window position {requested}: '
        f'last position {actual}, destination on screen {screen} {destination}, '
        f'window geometry {geometry(window)}'
    )


def button(number, down):
    if not xt.XTestFakeButtonEvent(display, number, down, 0):
        raise RuntimeError(f'XTest rejected button {number} (pressed={bool(down)})')
    x.XSync(display, 0)


def press_key(keysym):
    keycode = x.XKeysymToKeycode(display, keysym)
    if not keycode or not all(xt.XTestFakeKeyEvent(display, keycode, down, 0) for down in (1, 0)):
        raise RuntimeError(f'XTest rejected keysym {keysym:#x}')
    x.XSync(display, 0)


def wait(predicate, description, seconds=90):
    deadline = time.monotonic() + seconds
    while time.monotonic() < deadline:
        result = predicate()
        if result:
            return result
        time.sleep(.2)
    raise AssertionError(f'Timed out waiting for {description}')


def purple(rgb):
    return all(abs(a - b) <= 12 for a, b in zip(rgb, (92, 99, 223)))


def palette_row(image):
    pixels = image.load()
    counts = [(sum(purple(pixels[x, y]) for x in range(600, min(1250, image.width))), y) for y in range(180, image.height - 35)]
    count, row = max(counts)
    return row if count >= 6 else None


def canvas_top(image, toolbar_row, start_x, end_x):
    # Read the horizontal border below the toolbar from the screenshot.
    # It stays below all controls even when the toolbar wraps at higher zoom.
    pixels = image.load()
    for y in range(toolbar_row + 10, min(toolbar_row + 125, image.height - 100)):
        if all(
            all(abs(channel - border) <= 9 for channel, border in zip(pixels[x, y], (239, 240, 246)))
            for x in range(start_x, end_x + 1, 10)
        ):
            return y
    return None


def run(zoom):
    profile = artifacts / str(zoom)
    project = profile / 'project'
    (project / '.notarium').mkdir(parents=True)
    note = {'id': 'note', 'title': 'Drawing check', 'parentId': None, 'tags': [], 'updated': '2026-01-01T00:00:00Z', 'content': {'type': 'doc', 'content': [{'type': 'drawingObject', 'attrs': {'data': {'id': 'drawing', 'type': 'drawing', 'shapes': []}}}, {'type': 'paragraph'}]}}
    workspace = {'version': 2, 'name': 'Pointer check', 'notes': [note], 'folders': [], 'activeId': 'note', 'tabs': ['note']}
    note_path = project / 'Drawing check.notarium.json'
    note_path.write_text(json.dumps(note))
    (project / '.notarium/workspace.json').write_text(json.dumps(workspace))
    app = profile / 'data/dev.notarium.desktop'
    app.mkdir(parents=True)
    (app / 'project-location.json').write_text(json.dumps({'path': str(project.resolve())}))
    preferences = app / 'preferences.json'
    preferences.write_text(json.dumps({'zoom': zoom}))
    config = profile / 'config/dev.notarium.desktop'
    config.mkdir(parents=True)
    (config / '.window-state.json').write_text(json.dumps({'main': {'width': 1300, 'height': 900, 'x': 30, 'y': 40, 'prev_x': 30, 'prev_y': 40, 'maximized': False, 'visible': True, 'decorated': True, 'fullscreen': False}}))
    old = {tuple(prop(w, '_NET_WM_PID')) for w in prop(root, '_NET_CLIENT_LIST')}
    env = dict(os.environ, XDG_DATA_HOME=str((profile / 'data').resolve()), XDG_CONFIG_HOME=str((profile / 'config').resolve()), XDG_CACHE_HOME=str((profile / 'cache').resolve()), WEBKIT_DISABLE_DMABUF_RENDERER='1')
    with (profile / 'application.log').open('w') as log:
        process = subprocess.Popen(['dbus-run-session', '--', str(binary)], env=env, stdout=log, stderr=log, start_new_session=True)
        try:
            window = None

            def find_window():
                assert process.poll() is None, (profile / 'application.log').read_text()
                return next((w for w in prop(root, '_NET_CLIENT_LIST') if tuple(prop(w, '_NET_WM_PID')) not in old and b'Notarium' in prop(w, '_NET_WM_NAME')), None)
            window = wait(find_window, f'Notarium window at {zoom}%')
            wait(lambda: 'mathCompletion' in json.loads(preferences.read_text()), 'preferences to load')
            activate(window)
            time.sleep(.5)
            start_x, end_x = 520, 620
            # Reveal the controls over the first drawing before reading the palette.
            motion(window, 720, 545)
            time.sleep(.2)
            pencil_selected = False
            for _ in range(25):
                image = capture(window, profile / 'before.png')
                row = palette_row(image)
                top = canvas_top(image, row, start_x, end_x) if row is not None else None
                if row is not None and top is not None and row >= 260:
                    if pencil_selected:
                        break
                    # The pencil is 254 CSS pixels left of the purple swatch in this toolbar.
                    pixels = image.load()
                    swatch = [x for x in range(600, min(1250, image.width)) if purple(pixels[x, row])]
                    pencil_x = (swatch[0] + swatch[-1]) / 2 - 254 * zoom / 100
                    motion(window, pencil_x, row)
                    button(1, 1)
                    button(1, 0)
                    pencil_selected = True
                    time.sleep(.3)
                    continue
                motion(window, 720, 545)
                wheel = 4 if row is not None and row < 260 else 5
                button(wheel, 1)
                button(wheel, 0)
                time.sleep(.2)
            else:
                raise AssertionError('Drawing canvas not visible; see before.png')
            before_pixels = image.load()
            initial_shape_count = len(json.loads(note_path.read_text())['content']['content'][0]['attrs']['data']['shapes'])
            start, end = (start_x, top + 22), (end_x, top + 62)
            trace = [motion(window, *start)]
            cursor = wait_for_canvas(window, start, zoom)
            button(1, 1)
            try:
                for step in range(1, 21):
                    px = start[0] + (end[0] - start[0]) * step / 20
                    py = start[1] + (end[1] - start[1]) * step / 20
                    trace.append(motion(window, px, py))
                    time.sleep(.025)
            finally:
                button(1, 0)
                (profile / 'input.json').write_text(json.dumps({
                    'zoom': zoom,
                    'window': geometry(window),
                    'expected': [*start, *end],
                    'physicalPointerTrace': trace,
                    'cursorBeforePress': cursor,
                }, indent=2))
            wait(
                lambda: len(json.loads(note_path.read_text())['content']['content'][0]['attrs']['data']['shapes']) > initial_shape_count,
                f'a new saved stroke at {zoom}% (initial count {initial_shape_count}); see {profile}/failure.png',
            )
            press_key(0xff1b)  # Escape
            time.sleep(.3)
            image = capture(window, profile / 'after.png')
            pixels = image.load()
            # The pencil starts with black ink; the purple swatch is used
            # only to locate the toolbar.
            stroke = [
                (x, y)
                for y in range(top + 1, image.height - 35)
                for x in range(350, min(1280, image.width))
                if max(pixels[x, y]) <= 20 < max(before_pixels[x, y])
            ]
            assert stroke, f'No rendered stroke at zoom {zoom}; see {profile}/after.png'
            bounds = [min(x for x, _ in stroke), min(y for _, y in stroke), max(x for x, _ in stroke), max(y for _, y in stroke)]
            expected = [*start, *end]
            error = max(abs(a - b) for a, b in zip(bounds, expected))
            result = {'zoom': zoom, 'expected': expected, 'rendered': bounds, 'maxErrorPixels': error}
            (profile / 'result.json').write_text(json.dumps(result, indent=2))
            print(json.dumps(result), flush=True)
            assert error <= 5, f'Cursor/stroke offset {error}px; artifacts: {profile}'
        except Exception:
            if window and process.poll() is None:
                try:
                    capture(window, profile / 'failure.png')
                except Exception as error:
                    print(f'Could not capture failure: {error}', flush=True)
            raise
        finally:
            try:
                os.killpg(process.pid, signal.SIGTERM)
            except ProcessLookupError:
                pass
            process.wait(timeout=10)


print('Native drawing pixel artifacts:', artifacts.resolve(), flush=True)
for zoom in args.zooms:
    run(zoom)
print('PASS: real pointer input and captured stroke pixels agree', flush=True)
