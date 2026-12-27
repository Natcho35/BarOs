"""Pure-Python ISO/IEC 18004 QR Code SVG generator (Byte mode, ECC Level M, V1-V10)."""

from __future__ import annotations

# Version -> (size, data_codewords, ecc_per_block, g1_blocks, g1_data, g2_blocks, g2_data, remainder_bits)
_VERSION_SPECS: dict[int, tuple[int, int, int, int, int, int, int, int]] = {
    1: (21, 16, 10, 1, 16, 0, 0, 0),
    2: (25, 28, 16, 1, 28, 0, 0, 7),
    3: (29, 44, 26, 1, 44, 0, 0, 7),
    4: (33, 64, 18, 2, 32, 0, 0, 7),
    5: (37, 86, 24, 2, 43, 0, 0, 7),
    6: (41, 108, 16, 4, 27, 0, 0, 7),
    7: (45, 124, 18, 4, 31, 0, 0, 0),
    8: (49, 154, 22, 2, 38, 2, 39, 0),
    9: (53, 182, 22, 3, 36, 2, 37, 0),
    10: (57, 216, 26, 4, 43, 1, 44, 0),
}

_ALIGNMENT_CENTERS: dict[int, list[int]] = {
    1: [],
    2: [6, 18],
    3: [6, 22],
    4: [6, 26],
    5: [6, 30],
    6: [6, 34],
    7: [6, 22, 38],
    8: [6, 24, 42],
    9: [6, 26, 46],
    10: [6, 28, 50],
}

# GF(256) with primitive polynomial 0x11D
_GF_EXP = [0] * 512
_GF_LOG = [0] * 256
_val = 1
for _i in range(255):
    _GF_EXP[_i] = _val
    _GF_LOG[_val] = _i
    _val <<= 1
    if _val & 0x100:
        _val ^= 0x11D
for _i in range(255, 512):
    _GF_EXP[_i] = _GF_EXP[_i - 255]


def _gf_mul(a: int, b: int) -> int:
    if a == 0 or b == 0:
        return 0
    return _GF_EXP[_GF_LOG[a] + _GF_LOG[b]]


def _rs_generator_poly(degree: int) -> list[int]:
    poly = [1]
    for i in range(degree):
        root = _GF_EXP[i]
        nxt = [0] * (len(poly) + 1)
        for j, coef in enumerate(poly):
            nxt[j] ^= coef
            nxt[j + 1] ^= _gf_mul(coef, root)
        poly = nxt
    return poly


def _rs_encode(data: list[int], ecc_len: int) -> list[int]:
    gen = _rs_generator_poly(ecc_len)
    buf = data + [0] * ecc_len
    for i in range(len(data)):
        factor = buf[i]
        if factor != 0:
            for j in range(1, len(gen)):
                buf[i + j] ^= _gf_mul(gen[j], factor)
    return buf[len(data) :]


def _choose_version(payload_len: int) -> int:
    for version in range(1, 11):
        data_cw = _VERSION_SPECS[version][1]
        cc_bits = 8 if version <= 9 else 16
        capacity = (data_cw * 8 - 4 - cc_bits) // 8
        if payload_len <= capacity:
            return version
    raise ValueError("QR kod için metin çok uzun (en fazla 213 bayt).")


def _encode_codewords(text: str) -> tuple[int, list[int]]:
    raw = text.encode("utf-8")
    version = _choose_version(len(raw))
    _, data_cw, ecc_len, g1_blocks, g1_data, g2_blocks, g2_data, _ = _VERSION_SPECS[version]
    cc_bits = 8 if version <= 9 else 16

    bits: list[int] = []

    def push_bits(val: int, count: int) -> None:
        for shift in range(count - 1, -1, -1):
            bits.append((val >> shift) & 1)

    push_bits(0b0100, 4)  # Byte mode
    push_bits(len(raw), cc_bits)
    for b in raw:
        push_bits(b, 8)

    total_data_bits = data_cw * 8
    terminator_len = min(4, total_data_bits - len(bits))
    push_bits(0, terminator_len)
    while len(bits) % 8 != 0:
        bits.append(0)

    data_bytes = [
        int("".join(str(bit) for bit in bits[i : i + 8]), 2)
        for i in range(0, len(bits), 8)
    ]
    pad_cycle = (0xEC, 0x11)
    pad_idx = 0
    while len(data_bytes) < data_cw:
        data_bytes.append(pad_cycle[pad_idx % 2])
        pad_idx += 1

    data_blocks: list[list[int]] = []
    ecc_blocks: list[list[int]] = []
    offset = 0
    for _ in range(g1_blocks):
        blk = data_bytes[offset : offset + g1_data]
        offset += g1_data
        data_blocks.append(blk)
        ecc_blocks.append(_rs_encode(blk, ecc_len))
    for _ in range(g2_blocks):
        blk = data_bytes[offset : offset + g2_data]
        offset += g2_data
        data_blocks.append(blk)
        ecc_blocks.append(_rs_encode(blk, ecc_len))

    interleaved: list[int] = []
    max_data = max(len(b) for b in data_blocks)
    for i in range(max_data):
        for blk in data_blocks:
            if i < len(blk):
                interleaved.append(blk[i])
    for i in range(ecc_len):
        for blk in ecc_blocks:
            interleaved.append(blk[i])

    return version, interleaved


def _format_bits(mask: int) -> int:
    # ECC level M = 00
    data = (0b00 << 3) | mask
    rem = data << 10
    for bit in range(14, 9, -1):
        if rem & (1 << bit):
            rem ^= 0x537 << (bit - 10)
    return ((data << 10) | rem) ^ 0x5412


def _version_bits(version: int) -> int:
    rem = version << 12
    for bit in range(17, 11, -1):
        if rem & (1 << bit):
            rem ^= 0x1F25 << (bit - 12)
    return (version << 12) | rem


def _build_base_matrix(version: int) -> tuple[list[list[bool]], list[list[bool]]]:
    size = _VERSION_SPECS[version][0]
    modules = [[False] * size for _ in range(size)]
    reserved = [[False] * size for _ in range(size)]

    def set_fn(r: int, c: int, val: bool) -> None:
        if 0 <= r < size and 0 <= c < size:
            modules[r][c] = val
            reserved[r][c] = True

    def place_finder(top: int, left: int) -> None:
        for dr in range(-1, 8):
            for dc in range(-1, 8):
                r, c = top + dr, left + dc
                if not (0 <= r < size and 0 <= c < size):
                    continue
                if dr in (-1, 7) or dc in (-1, 7):
                    set_fn(r, c, False)
                elif dr in (0, 6) or dc in (0, 6) or (2 <= dr <= 4 and 2 <= dc <= 4):
                    set_fn(r, c, True)
                else:
                    set_fn(r, c, False)

    place_finder(0, 0)
    place_finder(0, size - 7)
    place_finder(size - 7, 0)

    centers = _ALIGNMENT_CENTERS[version]
    for cy in centers:
        for cx in centers:
            if reserved[cy][cx]:
                continue
            for dr in range(-2, 3):
                for dc in range(-2, 3):
                    val = max(abs(dr), abs(dc)) in (0, 2)
                    set_fn(cy + dr, cx + dc, val)

    for i in range(8, size - 8):
        if not reserved[6][i]:
            set_fn(6, i, i % 2 == 0)
        if not reserved[i][6]:
            set_fn(i, 6, i % 2 == 0)

    # Dark module
    set_fn(4 * version + 9, 8, True)

    # Reserve format info cells
    for i in range(9):
        reserved[8][i] = True
        reserved[i][8] = True
    for i in range(8):
        reserved[8][size - 1 - i] = True
        reserved[size - 1 - i][8] = True

    # Version info for V7+
    if version >= 7:
        vbits = _version_bits(version)
        for i in range(18):
            bit = bool((vbits >> i) & 1)
            r = i // 3
            c = size - 11 + (i % 3)
            set_fn(r, c, bit)
            set_fn(c, r, bit)

    return modules, reserved


def _apply_format_bits(modules: list[list[bool]], size: int, mask: int) -> None:
    fmt = _format_bits(mask)
    # Around top-left finder
    for i in range(6):
        modules[8][i] = bool((fmt >> i) & 1)
    modules[8][7] = bool((fmt >> 6) & 1)
    modules[8][8] = bool((fmt >> 7) & 1)
    modules[7][8] = bool((fmt >> 8) & 1)
    for i in range(9, 15):
        modules[14 - i][8] = bool((fmt >> i) & 1)

    # Bottom-left and top-right
    for i in range(8):
        modules[size - 1 - i][8] = bool((fmt >> i) & 1)
    for i in range(8, 15):
        modules[8][size - 15 + i] = bool((fmt >> i) & 1)


def _mask_predicate(mask: int, r: int, c: int) -> bool:
    if mask == 0:
        return (r + c) % 2 == 0
    if mask == 1:
        return r % 2 == 0
    if mask == 2:
        return c % 3 == 0
    if mask == 3:
        return (r + c) % 3 == 0
    if mask == 4:
        return (r // 2 + c // 3) % 2 == 0
    if mask == 5:
        return ((r * c) % 2 + (r * c) % 3) == 0
    if mask == 6:
        return (((r * c) % 2 + (r * c) % 3) % 2) == 0
    return (((r + c) % 2 + (r * c) % 3) % 2) == 0


def _penalty_score(modules: list[list[bool]], size: int) -> int:
    score = 0

    def line_penalty(line: list[bool]) -> int:
        pts = 0
        run = 1
        for i in range(1, len(line)):
            if line[i] == line[i - 1]:
                run += 1
            else:
                if run >= 5:
                    pts += 3 + (run - 5)
                run = 1
        if run >= 5:
            pts += 3 + (run - 5)
        for i in range(len(line) - 10):
            seg = line[i : i + 11]
            if seg == [True, False, True, True, True, False, True, False, False, False, False] or seg == [
                False, False, False, False, True, False, True, True, True, False, True
            ]:
                pts += 40
        return pts

    for r in range(size):
        score += line_penalty(modules[r])
    for c in range(size):
        score += line_penalty([modules[r][c] for r in range(size)])

    for r in range(size - 1):
        for c in range(size - 1):
            v = modules[r][c]
            if v == modules[r][c + 1] == modules[r + 1][c] == modules[r + 1][c + 1]:
                score += 3

    dark = sum(1 for r in range(size) for c in range(size) if modules[r][c])
    pct = (dark * 100) / (size * size)
    score += int(abs(pct - 50) // 5) * 10
    return score


def _place_data(
    modules: list[list[bool]],
    reserved: list[list[bool]],
    size: int,
    codewords: list[int],
    remainder_bits: int,
) -> None:
    bits: list[int] = []
    for cw in codewords:
        for shift in range(7, -1, -1):
            bits.append((cw >> shift) & 1)
    bits.extend([0] * remainder_bits)

    idx = 0
    col = size - 1
    upward = True
    while col > 0:
        if col == 6:
            col -= 1
        rows = range(size - 1, -1, -1) if upward else range(size)
        for r in rows:
            for dc in (0, -1):
                c = col + dc
                if not reserved[r][c]:
                    modules[r][c] = bool(bits[idx]) if idx < len(bits) else False
                    idx += 1
        upward = not upward
        col -= 2


def encode_qr_matrix(text: str) -> list[list[bool]]:
    version, codewords = _encode_codewords(text)
    size, _, _, _, _, _, _, remainder_bits = _VERSION_SPECS[version]
    base, reserved = _build_base_matrix(version)
    _place_data(base, reserved, size, codewords, remainder_bits)

    best_score: int | None = None
    best_matrix: list[list[bool]] = base
    for mask in range(8):
        cand = [row[:] for row in base]
        for r in range(size):
            for c in range(size):
                if not reserved[r][c] and _mask_predicate(mask, r, c):
                    cand[r][c] = not cand[r][c]
        _apply_format_bits(cand, size, mask)
        s = _penalty_score(cand, size)
        if best_score is None or s < best_score:
            best_score = s
            best_matrix = cand

    return best_matrix


def generate_qr_svg(text: str, margin: int = 4, size_px: int = 200) -> str:
    matrix = encode_qr_matrix(text)
    dim = len(matrix)
    total = dim + margin * 2
    paths: list[str] = []
    for r, row in enumerate(matrix):
        y = r + margin
        c = 0
        while c < dim:
            if row[c]:
                start = c
                while c < dim and row[c]:
                    c += 1
                width = c - start
                paths.append(f"M{start + margin},{y}h{width}v1h-{width}z")
            else:
                c += 1
    d_attr = "".join(paths)
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {total} {total}" '
        f'width="{size_px}" height="{size_px}" role="img" aria-label="QR Kod" '
        f'shape-rendering="crispEdges">'
        f'<rect width="{total}" height="{total}" fill="#FFFFFF"/>'
        f'<path d="{d_attr}" fill="#111111"/>'
        f"</svg>"
    )
