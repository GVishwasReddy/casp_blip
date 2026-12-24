"""Prints the easing tables in core/boot.cpp: the website's cubic-bezier curves, 33 steps, x 256."""
def bez(x1, y1, x2, y2):
    f = lambda a, b, t: 3 * a * t * (1 - t) ** 2 + 3 * b * t * t * (1 - t) + t ** 3
    out = []
    for i in range(33):
        lo, hi = 0, 1
        for _ in range(40):
            m = (lo + hi) / 2
            if f(x1, x2, m) < i / 32: lo = m
            else: hi = m
        out.append(round(256 * f(y1, y2, lo)))
    return out
for name, c in dict(EASE=(.22, 1, .36, 1), POP=(.3, 1.4, .5, 1), SNAP=(.3, 1.5, .5, 1), INOUT=(.42, 0, .58, 1)).items():
    print(f'static const int16_t {name}[33] = {{' + ', '.join(map(str, bez(*c))) + '};')
