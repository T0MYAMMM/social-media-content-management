"""WCAG 2.2 contrast for the Seed to Bloom token pairs, read from app/globals.css."""
import re, sys
from pathlib import Path

css = Path(sys.argv[1]).read_text()

def block(selector: str) -> dict[str, str]:
    m = re.search(r"^" + re.escape(selector) + r"\s*\{(.*?)\n\}", css, re.S | re.M)
    return dict(re.findall(r"--([\w-]+):\s*(#[0-9a-fA-F]{6});", m.group(1)))

light = block(":root")
dark = {**light, **block(".dark")}

def rgb(h): return [int(h[i:i+2], 16) / 255 for i in (1, 3, 5)]
def lin(c): return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
def lum(h): r, g, b = map(lin, rgb(h)); return 0.2126*r + 0.7152*g + 0.0722*b
def ratio(a, b):
    la, lb = sorted((lum(a), lum(b)), reverse=True); return (la + 0.05) / (lb + 0.05)

# color-mix(in oklab, X 86%, ink) for the hover tokens
def to_oklab(h):
    r, g, b = map(lin, rgb(h))
    l = 0.4122214708*r + 0.5363325363*g + 0.0514459929*b
    m = 0.2119034982*r + 0.6806995451*g + 0.1073969566*b
    s = 0.0883024619*r + 0.2817188376*g + 0.6299787005*b
    l, m, s = l ** (1/3), m ** (1/3), s ** (1/3)
    return (0.2104542553*l + 0.7936177850*m - 0.0040720468*s,
            1.9779984951*l - 2.4285922050*m + 0.4505937099*s,
            0.0259040371*l + 0.7827717662*m - 0.8086757660*s)
def from_oklab(L, a, b):
    l = (L + 0.3963377774*a + 0.2158037573*b) ** 3
    m = (L - 0.1055613458*a - 0.0638541728*b) ** 3
    s = (L - 0.0894841775*a - 1.2914855480*b) ** 3
    rgbl = (4.0767416621*l - 3.3077115913*m + 0.2309699292*s,
            -1.2684380046*l + 2.6097574011*m - 0.3413193965*s,
            -0.0041960863*l - 0.7034186147*m + 1.7076147010*s)
    def enc(c):
        c = min(max(c, 0), 1)
        return 12.92*c if c <= 0.0031308 else 1.055*c ** (1/2.4) - 0.055
    return "#" + "".join(f"{round(enc(c)*255):02x}" for c in rgbl)
def mix(x, y, p):
    a, b = to_oklab(x), to_oklab(y)
    return from_oklab(*[p*i + (1-p)*j for i, j in zip(a, b)])

for t in (light, dark):
    t["accent-hover"] = mix(t["grape"], t["ink"], 0.86)
    t["danger-solid-hover"] = mix(t["danger-solid"], t["ink"], 0.86)
    t["disabled-fill"], t["disabled-ink"], t["disabled-line"] = t["surface-2"], t["ink-muted"], t["line"]
    for k in ("fill", "ink", "mark"):
        t[f"stage-publishing-{k}"] = t[f"stage-scheduled-{k}"]

STAGES = ["ideation", "production", "scheduled", "publishing", "published", "failed"]
SURF = ["bg", "surface", "surface-2"]
text = []  # (fg, bg, use)
for s in SURF:
    text += [("ink", s, "body text"), ("ink-muted", s, "secondary text, quiet card stage word"),
             ("accent-ink", s, "links, active nav item"), ("danger-text", s, "error text")]
text += [("grape", "bg", "text-brand (Pulse brand name)"), ("grape", "surface", "text-brand on cards"),
         ("on-grape", "grape", "primary button label"), ("on-grape", "accent-hover", "primary button hover"),
         ("danger-on-solid", "danger-solid", "destructive button"), ("danger-on-solid", "danger-solid-hover", "destructive hover"),
         ("danger-ink", "danger-tint", "danger note"), ("warning-ink", "warning-tint", "may-be-live notice, score 50-74, notification count"),
         ("success-ink", "success-tint", "score 75+"), ("disabled-ink", "disabled-fill", "disabled button label"),
         ("bg", "ink", "calendar today circle")]
text += [(f"stage-{s}-ink", f"stage-{s}-fill", "stage chip, filled card text") for s in STAGES]
ui = []
for s in SURF:
    ui += [("control-line", s, "input and outline button border"), ("focus", s, "focus ring")]
    ui += [(f"stage-{st}-mark", s, "stage glyph on surface") for st in STAGES if st != "publishing"]
ui += [("line-strong", "surface-2", "quiet card edge vs column"), ("ink-muted", "surface-2", "quiet card hover/drag edge"),
       ("line-strong", "surface", "empty-column dashed edge"), ("success-mark", "surface", "brand do icon")]
ui += [(f"pillar-{i}", s, "pillar dot") for i in range(1, 9) for s in ("bg", "surface")]
ui += [(f"stage-{s}-ink", f"stage-{s}-fill", "outlined chip on a filled card") for s in ("scheduled", "failed")]

rows, fails = [], 0
for kind, pairs, need in (("text", text, 4.5), ("non-text", ui, 3.0)):
    for fg, bg, use in pairs:
        lr, dr = ratio(light[fg], light[bg]), ratio(dark[fg], dark[bg])
        ok = lr >= need and dr >= need
        fails += not ok
        rows.append(f"| {kind} | `{fg}` on `{bg}` | {use} | {lr:.2f} | {dr:.2f} | {need} | {'PASS' if ok else 'FAIL'} |")
print("| Kind | Pair | Used for | Light | Dark | Needs | Result |\n|---|---|---|---|---|---|---|")
print("\n".join(rows))
print(f"\n{len(rows)} pairs, {fails} failing. accent-hover light {light['accent-hover']} dark {dark['accent-hover']}; danger-solid-hover light {light['danger-solid-hover']} dark {dark['danger-solid-hover']}.")
