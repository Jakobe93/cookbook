"""ReadyMade brand art: the app icon, the splash image, the intro-animation layers and a
preview video of the intro, all drawn from assets/brand/cloche-base.png (the dome and plate
render from ElevenLabs) with the clock, check, handle and shine drawn on top in code.

    python3 scripts/brand/brand.py assets            # rewrite every icon/splash/intro file
    python3 scripts/brand/brand.py preview out.mp4   # intro animation preview (needs ffmpeg)

Needs: pip install cairocffi numpy pillow
Keep the numbers here in step with src/components/IntroSplash.tsx.
"""
import math, os, subprocess, sys
import cairocffi as cairo
import numpy as np
from PIL import Image

ROOT = os.path.join(os.path.dirname(__file__), '..', '..')
ASSETS = os.path.join(ROOT, 'assets')
NAVY = (0x14/255, 0x1A/255, 0x20/255); CREAM = (0xF6/255, 0xF3/255, 0xEE/255); CYAN = (0x34/255, 0xC9/255, 0xE8/255)
NAVY8 = np.array([0x14, 0x1A, 0x20], np.float32)

# All in the 1024 x 1024 icon space.
DX, DY, RX, RY = 510.5, 659, 294.5, 286           # dome: half-ellipse measured from the render
SHINE = (511, 660, 243, -159, -113, 28)           # centre x, y, radius, start/end degrees, width
START = (DX, DY - RY + 4, 112)                    # clock centre x, y, radius on the dome's peak
END = (712, 568, 96)                              # clock centre x, y, radius as the icon badge
CTRL = (700, 380)                                 # curve the clock follows between them
ICON_SHIFT, SPLASH_SHIFT = -28, -14               # vertical centring of the icon and the splash


def surface(w=1024, h=1024):
    s = cairo.ImageSurface(cairo.FORMAT_ARGB32, w, h); c = cairo.Context(s)
    c.set_line_cap(cairo.LINE_CAP_ROUND); c.set_line_join(cairo.LINE_JOIN_ROUND)
    return s, c


def plate_surface():
    a = np.asarray(Image.open(os.path.join(ASSETS, 'brand', 'cloche-base.png')).convert('RGB')).copy()
    alpha = soft_alpha(a); alpha[:660] = 0                      # keep only the plate
    rgba = np.dstack([a, (alpha*255).round().astype(np.uint8)])
    # cairo wants premultiplied BGRA
    pre = (rgba[..., :3].astype(np.float32)*alpha[..., None]).round().astype(np.uint8)
    bgra = np.dstack([pre[..., 2], pre[..., 1], pre[..., 0], rgba[..., 3]]).copy()
    return cairo.ImageSurface.create_for_data(bytearray(bgra.tobytes()), cairo.FORMAT_ARGB32, 1024, 1024, 4096)


def soft_alpha(rgb):
    d = np.sqrt(((rgb.astype(np.float32) - NAVY8)**2).sum(2)); return np.clip((d - 14)/16, 0, 1)


def draw_base(c, plate):
    """Plate, dome, shine and handle: everything that never moves."""
    c.set_source_surface(plate, 0, 0); c.paint()
    c.save(); c.translate(DX, DY); c.scale(RX, RY); c.arc(0, 0, 1, math.pi, 2*math.pi); c.close_path(); c.restore()
    c.set_source_rgb(*CREAM); c.fill()
    x, y, r, a0, a1, w = SHINE
    c.arc(x, y, r, math.radians(a0), math.radians(a1)); c.set_line_width(w); c.set_source_rgb(*NAVY); c.stroke()
    c.set_source_rgb(*CREAM)
    c.rectangle(DX - 12, DY - RY - 22, 24, 30); c.fill()
    c.save(); c.translate(DX, DY - RY - 34); c.scale(36, 24); c.arc(0, 0, 1, 0, 2*math.pi); c.restore(); c.fill()


def draw_face(c, cx, cy, R):
    """Navy gap ring, cream face and hour notches (no hands)."""
    c.arc(cx, cy, R*1.12, 0, 2*math.pi); c.set_source_rgb(*NAVY); c.fill()
    c.arc(cx, cy, R, 0, 2*math.pi); c.set_source_rgb(*CREAM); c.fill()
    c.set_source_rgb(*NAVY)
    for h in range(12):
        a = math.radians(h*30); big = h % 3 == 0
        r0, r1 = R*(0.70 if big else 0.76), R*0.88
        c.set_line_width(R*(0.08 if big else 0.055))
        c.move_to(cx + r0*math.sin(a), cy - r0*math.cos(a)); c.line_to(cx + r1*math.sin(a), cy - r1*math.cos(a)); c.stroke()


# Hands: short (hour) and long (minute), as fractions of the clock radius. They pivot on one
# point; settled, they point to 10:30 and 1:18 and read as a check mark. The pivot sits a
# little below centre once settled so the check looks centred in the face.
SHORT, LONG, WIDTH = 0.36, 0.62, 0.30
SHORT_END, LONG_END = 315, 360 + 38                 # degrees clockwise from 12 during the sweep
PIVOT_END = (-0.06, 0.16)


def draw_hands(c, cx, cy, R, short_deg, long_deg, pivot):
    vx, vy = cx + R*PIVOT_END[0]*pivot, cy + R*PIVOT_END[1]*pivot
    def tip(deg, L):
        a = math.radians(deg); return (vx + L*R*math.sin(a), vy - L*R*math.cos(a))
    c.set_line_width(R*WIDTH); c.set_source_rgb(*CYAN)
    c.move_to(*tip(short_deg, SHORT)); c.line_to(vx, vy); c.line_to(*tip(long_deg, LONG)); c.stroke()


# Motion: one move, the clock gliding along the curve while the hands sweep, with a small
# settle on the hands at the end.
def ease_io(x): x = min(max(x, 0.0), 1.0); return x*x*(3 - 2*x)
def sweep(p): return ease_io(p) + 0.05*math.sin(math.pi*min(max((p - 0.72)/0.28, 0.0), 1.0))


def clock_at(p):
    m = ease_io(p)
    x = (1-m)**2*START[0] + 2*(1-m)*m*CTRL[0] + m*m*END[0]
    y = (1-m)**2*START[1] + 2*(1-m)*m*CTRL[1] + m*m*END[1]
    return x, y, START[2] + (END[2] - START[2])*m, m


def draw_state(c, plate, p, shift):
    c.save(); c.translate(0, shift)
    draw_base(c, plate)
    x, y, R, m = clock_at(p); e = sweep(p)
    draw_face(c, x, y, R); draw_hands(c, x, y, R, SHORT_END*e, LONG_END*e, m)
    c.restore()


def to_array(s):
    s.flush(); h, w = s.get_height(), s.get_width()
    a = np.frombuffer(bytes(s.get_data()), np.uint8).reshape(h, w, 4)
    rgb = a[..., [2, 1, 0]].astype(np.float32); al = a[..., 3:4].astype(np.float32)/255
    rgb = np.where(al > 0, rgb/np.maximum(al, 1e-6), 0)           # un-premultiply
    return np.dstack([rgb.clip(0, 255).round().astype(np.uint8), a[..., 3]])


def save(arr, name, size=None, flat=False):
    im = Image.fromarray(arr, 'RGBA')
    if flat:
        bg = Image.new('RGBA', im.size, (0x14, 0x1A, 0x20, 255)); bg.alpha_composite(im); im = bg.convert('RGB')
    if size: im = im.resize(size, Image.LANCZOS)
    im.save(os.path.join(ASSETS, name)); print('wrote assets/' + name)


def to_light(arr):
    """Light-mode copy of an RGBA layer: cream and navy swap places, the cyan check stays."""
    rgb = arr[..., :3].astype(np.float32)
    navy, cream = NAVY8, np.array([0xF6, 0xF3, 0xEE], np.float32)
    t = np.clip((rgb.mean(2) - navy.mean())/(cream.mean() - navy.mean()), 0, 1)[..., None]  # 0 navy .. 1 cream
    swapped = navy*t + cream*(1 - t)
    cyan = np.clip(((rgb[..., 2] - rgb[..., 0]) - 60)/60, 0, 1)[..., None]
    out = swapped*(1 - cyan) + rgb*cyan
    return np.dstack([out.clip(0, 255).round().astype(np.uint8), arr[..., 3]])


def inset(arr, px=620):
    art = Image.fromarray(arr, 'RGBA').resize((px, px), Image.LANCZOS)
    c = Image.new('RGBA', (1024, 1024), (0, 0, 0, 0)); o = (1024 - px)//2; c.alpha_composite(art, (o, o))
    return np.asarray(c)


def assets():
    plate = plate_surface()
    s, c = surface(); draw_state(c, plate, 1.0, ICON_SHIFT); icon = to_array(s)
    save(icon, 'icon.png', flat=True)
    save(icon, 'favicon.png', (48, 48), flat=True)
    save(inset(icon), 'android-icon-foreground.png')
    Image.new('RGB', (1024, 1024), (0x14, 0x1A, 0x20)).save(os.path.join(ASSETS, 'android-icon-background.png'))
    # Themed (monochrome) icon: cream shapes only; the cyan check becomes a cut-out.
    rgb = icon[..., :3].astype(int); cyan = (rgb[..., 2] - rgb[..., 0]) > 60
    a = np.where(cyan, 0, icon[..., 3]).astype(np.uint8)
    mono = np.dstack([np.full(icon.shape[:2] + (3,), 255, np.uint8), a])
    save(inset(mono), 'android-icon-monochrome.png')
    # Splash: the intro's first frame (clock on the peak, hands at 12).
    s, c = surface(); draw_state(c, plate, 0.0, SPLASH_SHIFT); save(to_array(s), 'splash-icon.png')
    # Intro layers for src/components/IntroSplash.tsx.
    os.makedirs(os.path.join(ASSETS, 'intro'), exist_ok=True)
    s, c = surface(); c.translate(0, SPLASH_SHIFT); draw_base(c, plate); base = to_array(s)
    save(base, 'intro/base.png'); save(to_light(base), 'intro/base-light.png')
    R = START[2]; size = int(math.ceil(R*1.12))*2
    s, c = surface(size*2, size*2); c.scale(2, 2); draw_face(c, size/2, size/2, R); face = to_array(s)
    save(face, 'intro/clock.png'); save(to_light(face), 'intro/clock-light.png')


def preview(out, w=1080, h=1920, fps=30):
    """Mirrors src/components/IntroSplash.tsx at 300 dp on a 2.5x phone: navy, logo fades in,
    glide + sweep, rest, then the logo lifts away and the app settles in (HOME_SHOT, optional)."""
    plate = plate_surface(); k = float(os.environ.get('SCALE', 750/1024))
    blank, enter, hold, move, rest, exit_, tail = 0.4, 0.2, 0.15, 1.2, 0.45, 0.65, 1.0
    t_move = blank + enter + hold; t_exit = t_move + move + rest
    total = t_exit + exit_ + tail
    home = os.environ.get('HOME_SHOT')
    home_s = cairo.ImageSurface.create_from_png(home) if home else None
    def ease_cubic(x):
        x = min(max(x, 0.0), 1.0); return 4*x**3 if x < 0.5 else 1 - (-2*x + 2)**3/2
    def lerp_pts(x, pts):                                   # piecewise-linear like RN interpolate
        for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
            if x <= x1: return y0 + (y1 - y0)*min(max((x - x0)/(x1 - x0), 0.0), 1.0)
        return pts[-1][1]
    s, c = surface(w, h)
    p = subprocess.Popen(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'bgra', '-s', f'{w}x{h}',
                          '-r', str(fps), '-i', '-', '-c:v', 'libx264', '-crf', '18', '-preset', 'veryfast',
                          '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out + '.tmp.mp4'], stdin=subprocess.PIPE)
    for i in range(int(total*fps)):
        t = i/fps
        e = ease_cubic((t - t_exit)/exit_)
        c.set_operator(cairo.OPERATOR_SOURCE); c.set_source_rgb(*NAVY); c.paint(); c.set_operator(cairo.OPERATOR_OVER)
        if home_s and e > 0:                                   # the app settles in underneath
            a = lerp_pts(e, [(0, 0), (0.25, 0.35), (1, 1)]); sc = lerp_pts(e, [(0, 0.96), (0.25, 0.96), (1, 1)])
            c.save(); c.translate(w/2, h/2); c.scale(sc, sc); c.translate(-w/2, -h/2)
            c.scale(w/home_s.get_width(), h/home_s.get_height()); c.set_source_surface(home_s, 0, 0); c.paint_with_alpha(a); c.restore()
        navy = lerp_pts(e, [(0, 1), (0.3, 1), (1, 0)])
        c.push_group()
        c.set_source_rgb(*NAVY); c.paint()
        logo = min(max((t - blank)/enter, 0.0), 1.0) * lerp_pts(e, [(0, 1), (0.4, 0)])
        if logo > 0:
            c.push_group()
            lift, grow = lerp_pts(e, [(0, 0), (0.4, -25)]), lerp_pts(e, [(0, 1), (0.4, 1.08)])
            c.translate(w/2, h/2 + lift); c.scale(grow*k, grow*k); c.translate(-512, -512)
            draw_state(c, plate, min(max((t - t_move)/move, 0.0), 1.0), SPLASH_SHIFT)
            c.pop_group_to_source(); c.paint_with_alpha(logo)
        c.pop_group_to_source(); c.paint_with_alpha(navy)
        s.flush(); p.stdin.write(bytes(s.get_data()))
    p.stdin.close()
    if p.wait() == 0: os.replace(out + '.tmp.mp4', out); print('wrote', out)


if __name__ == '__main__':
    {'assets': lambda: assets(), 'preview': lambda: preview(sys.argv[2])}[sys.argv[1]]()
