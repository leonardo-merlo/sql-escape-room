"""The two people of the game, described part by part. Blender axes: x = their left, -y = front, z = up."""
from dataclasses import dataclass, field
from typing import Callable

import numpy as np

from sdf import (bend, cone, cut, ellipsoid, grow, join, keep, loft, mirror, rounded_box, smoothstep,
                 sphere, tube, vec)


@dataclass
class Body:
    """Joint positions of the left side; the right side is mirrored."""
    shoulder: np.ndarray
    elbow: np.ndarray
    wrist: np.ndarray
    hip: np.ndarray = field(default_factory=lambda: vec(0.085, 0.0, 0.80))
    knee: np.ndarray = field(default_factory=lambda: vec(0.092, -0.012, 0.44))
    ankle: np.ndarray = field(default_factory=lambda: vec(0.095, 0.018, 0.085))


@dataclass
class Part:
    name: str
    shape: Callable
    low: tuple
    high: tuple
    voxel: float
    triangles: int
    color: object
    material: str
    weights: str
    normal_step: float = 0.004


def srgb(value):
    channels = np.array([(value >> 16) & 255, (value >> 8) & 255, value & 255]) / 255
    return np.where(channels <= 0.04045, channels / 12.92, ((channels + 0.055) / 1.055) ** 2.4)


def make_body(shoulder_x):
    shoulder = vec(shoulder_x, 0.010, 1.285)
    upper = vec(0.62, 0.05, -0.78)
    lower = vec(0.50, -0.22, -0.84)
    elbow = shoulder + 0.255 * upper / np.linalg.norm(upper)
    return Body(shoulder, elbow, elbow + 0.225 * lower / np.linalg.norm(lower))


# ---------------------------------------------------------------- head

SKULL = (0.0, 0.010, 1.578)
EYE = (0.0375, -0.0855, 1.553)
EYE_RADIUS = 0.0215


def head_shape(jaw_width, softness):
    skull = join([
        ellipsoid(SKULL, (0.102, 0.120, 0.112)),
        ellipsoid((0, -0.020, 1.492), (jaw_width, 0.086, 0.080)),
        ellipsoid((0, -0.074, 1.437), (0.030 - 0.006 * softness, 0.030, 0.026)),
    ], 0.045)
    cheeks = mirror(ellipsoid((0.046, -0.066, 1.504), (0.037, 0.035, 0.036)))
    brow = mirror(tube([(0.008, -0.111, 1.584, 0.012), (0.036, -0.107, 1.590, 0.012), (0.060, -0.090, 1.586, 0.009)]))
    face = join([skull, cheeks, brow], 0.030)
    face = cut(face, mirror(ellipsoid((0.036, -0.114, 1.553), (0.021, 0.018, 0.017))), 0.016)
    nose = join([
        tube([(0, -0.108, 1.574, 0.0125), (0, -0.120, 1.546, 0.0112), (0, -0.129, 1.524, 0.0145)]),
        mirror(sphere((0.0130, -0.116, 1.519), 0.0100)),
    ], 0.012)
    face = join([face, nose], 0.020)
    ear = cut(mirror(ellipsoid((0.106, 0.014, 1.545), (0.014, 0.026, 0.036))),
              mirror(ellipsoid((0.120, 0.008, 1.547), (0.011, 0.014, 0.022))), 0.008)
    lid_cut = lambda points: 1.5610 - points[:, 2] + 0.25 * (points[:, 1] + 0.100)
    lids = keep(mirror(sphere(EYE, EYE_RADIUS + 0.0050)), lid_cut, 0.002)
    lower_cut = lambda points: points[:, 2] - 1.5415
    lower_lids = keep(mirror(sphere(EYE, EYE_RADIUS + 0.0040)), lower_cut, 0.002)
    neck = tube([(0, 0.022, 1.300, 0.058), (0, 0.016, 1.390, 0.051), (0, 0.010, 1.470, 0.054)])
    mouth_line = tube([(-0.032, -0.090, 1.4765, 0.003), (0, -0.108, 1.4710, 0.004), (0.032, -0.090, 1.4765, 0.003)])
    face = join([join([face, ear], 0.006), join([lids, lower_lids], 0.0)], 0.013)
    return cut(join([face, neck], 0.030), mouth_line, 0.006)


def lips_shape(fullness):
    upper = tube([(-0.032, -0.0880, 1.4770, 0.0020), (-0.009, -0.1050, 1.4770, 0.0046 * fullness),
                  (0.009, -0.1050, 1.4770, 0.0046 * fullness), (0.032, -0.0880, 1.4770, 0.0020)])
    lower = tube([(-0.029, -0.0895, 1.4745, 0.0020), (0, -0.1045, 1.4655, 0.0050 * fullness),
                  (0.029, -0.0895, 1.4745, 0.0020)])
    return join([upper, lower], 0.002)


def brows_shape(thickness, arch):
    return mirror(tube([(0.015, -0.1225, 1.5880 + arch, 0.0045 * thickness), (0.040, -0.1205, 1.5945 + arch, 0.0052 * thickness),
                        (0.070, -0.0965, 1.5865, 0.0028 * thickness)]))


def skin_color(base, blush):
    base = srgb(base)

    def color(points):
        result = np.tile(base, (len(points), 1))
        side = np.abs(points[:, 0])
        cheek = np.exp(-(((side - 0.054) / 0.026) ** 2 + ((points[:, 2] - 1.512) / 0.022) ** 2)) * (points[:, 1] < -0.04)
        tip = np.exp(-((side / 0.020) ** 2 + ((points[:, 2] - 1.520) / 0.018) ** 2)) * (points[:, 1] < -0.115)
        warm = np.clip(cheek + 0.7 * tip, 0, 1)[:, None] * 0.45
        return result * (1 - warm) + srgb(blush) * warm

    return color


# ---------------------------------------------------------------- hair

def around_head(azimuth, polar, scale):
    """Point on the skull: azimuth 0 = face, 90 = their left; polar 0 = top of the head."""
    a, p = np.radians(azimuth), np.radians(polar)
    return np.array([
        SKULL[0] + 0.102 * scale * np.sin(p) * np.sin(a),
        SKULL[1] - 0.120 * scale * np.sin(p) * np.cos(a),
        SKULL[2] + 0.112 * scale * np.cos(p),
    ])


def hair_cap(thickness, line):
    ys, zs = zip(*line)
    limit = lambda points: 0.7 * (np.interp(points[:, 1], ys, zs) - points[:, 2])
    return keep(ellipsoid(SKULL, (0.102 + thickness, 0.120 + thickness, 0.112 + thickness)), limit, 0.012)


def short_hair(random):
    locks = [hair_cap(0.012, [(-0.13, 1.640), (-0.075, 1.632), (-0.045, 1.600), (-0.030, 1.535), (-0.008, 1.535),
                              (0.004, 1.583), (0.036, 1.570), (0.052, 1.500), (0.120, 1.468)])]
    # Top and fringe: thick locks swept to their left, with some height at the front.
    for row, (start, end, lift) in enumerate([(4, 66, 1.15), (14, 60, 1.20), (30, 63, 1.16)]):
        for azimuth in np.linspace(-78, 62, 8):
            turn = azimuth + random.uniform(-6, 6) + row * 7
            polar = end + random.uniform(-4, 4) - 6 * abs(azimuth) / 78
            keys = [(*around_head(turn - 30, start, 1.04), 0.018),
                    (*around_head(turn - 8, (start + polar) / 2, lift + random.uniform(-0.02, 0.03)), 0.024),
                    (*around_head(turn + 12, polar - 8, lift - 0.05), 0.017),
                    (*around_head(turn + 24, polar + 3, 1.08), 0.004)]
            locks.append(tube(keys, 3))
    # Sides and back: short locks that follow the head down to the nape.
    for azimuth in np.arange(100, 262, 14):
        side = abs(180 - azimuth) / 80
        for start, end in [(16, 62), (48, 98 - 14 * side)]:
            turn = azimuth + random.uniform(-5, 5)
            drift = random.uniform(-10, 10)
            keys = [(*around_head(turn, start, 1.05), 0.018),
                    (*around_head(turn + drift * 0.5, (start + end) / 2, 1.07), 0.020),
                    (*around_head(turn + drift, end, 1.05), 0.006)]
            locks.append(tube(keys, 3))
    return join(locks, 0.005)


def long_hair(random):
    locks = [hair_cap(0.013, [(-0.13, 1.652), (-0.080, 1.640), (-0.050, 1.612), (-0.020, 1.585), (0.010, 1.545),
                              (0.040, 1.470), (0.120, 1.440)])]
    part = (22, 20)  # where the hair parts: slightly to their left
    crown = around_head(*part, 1.05)
    for sign in (-1, 1):
        for index, front in enumerate([38, 58, 78]):
            turn = sign * front
            sweep = around_head(turn, 58 + index * 5, 1.17 - 0.02 * index)
            temple = around_head(sign * (72 + index * 14), 88, 1.16)
            behind = 0.016 + 0.024 * index
            keys = [(*crown, 0.016), (*sweep, 0.022), (*temple, 0.021),
                    (sign * 0.113, behind - 0.012, 1.475, 0.021),
                    (sign * 0.104, behind + 0.012, 1.395, 0.022),
                    (sign * (0.112 + 0.008 * index), behind + 0.022, 1.318 - 0.012 * index, 0.020),
                    (sign * 0.098, behind + 0.030, 1.262 - 0.010 * index, 0.005)]
            locks.append(tube(keys))
    for index, azimuth in enumerate(np.linspace(104, 256, 10)):
        turn = azimuth + random.uniform(-4, 4)
        x = around_head(turn, 90, 1.12)[0]
        length = 1.205 - 0.035 * np.cos(np.radians(azimuth - 180)) + random.uniform(-0.012, 0.012)
        wave = random.uniform(-0.010, 0.010)
        keys = [(*around_head(turn, 12, 1.05), 0.020), (*around_head(turn, 50, 1.15), 0.027),
                (*around_head(turn, 88, 1.15), 0.028),
                (x * 1.00 + wave, 0.098 - 0.25 * abs(x), 1.450, 0.029),
                (x * 0.98 - wave, 0.118 - 0.22 * abs(x), 1.350, 0.030),
                (x * 0.96 + wave, 0.140 - 0.20 * abs(x), 1.265, 0.025),
                (x * 0.86, 0.142 - 0.20 * abs(x), length, 0.005)]
        locks.append(tube(keys))
    strands = lambda points: 0.0016 * smoothstep(1.695, 1.63, points[:, 2]) * np.sin(np.arctan2(points[:, 0], 0.02 - points[:, 1]) * 21 + 9 * points[:, 2])
    return bend(join(locks, 0.006), strands)


def hair_color(base, light):
    dark, bright = srgb(base), srgb(light)

    def color(points):
        # Lighter towards the top, with a soft streak pattern along the locks.
        angle = np.arctan2(points[:, 0], -(points[:, 1] - 0.01))
        streak = 0.5 + 0.5 * np.sin(angle * 23 + 5 * points[:, 2])
        amount = np.clip(smoothstep(1.50, 1.70, points[:, 2]) * 0.55 + streak * 0.25, 0, 1)[:, None]
        return dark * (1 - amount) + bright * amount

    return color


# ---------------------------------------------------------------- hands, legs and feet

def hand_shape(body, size):
    down = body.wrist - body.elbow
    down /= np.linalg.norm(down)
    palm = vec(-1.0, 0.0, 0.0) - down * (-down[0])
    palm /= np.linalg.norm(palm)
    thumb_side = np.cross(palm, down)
    if thumb_side[1] > 0:
        thumb_side = -thumb_side

    def at(along, side, inward=0.0):
        return body.wrist + size * (down * along + thumb_side * side + palm * inward)

    shapes = [rounded_box(at(0.046, 0.0), size * vec(0.036, 0.015, 0.042), 0.0135 * size, [thumb_side, palm, down]),
              cone(at(-0.030, 0), at(0.020, 0), 0.0245 * size, 0.0240 * size)]
    fingers = []
    for side, length, curl in [(0.0265, 0.066, 22), (0.0090, 0.074, 26), (-0.0090, 0.070, 31), (-0.0265, 0.056, 36)]:
        joints, angle, along, inward = [at(0.080, side)], 0.0, 0.080, 0.0
        for share in (0.42, 0.33, 0.25):
            angle += np.radians(curl)
            along += length * share * np.cos(angle)
            inward += length * share * np.sin(angle)
            joints.append(at(along, side * (1 + 0.10 * share), inward))
        radii = [0.0112, 0.0106, 0.0098, 0.0086]
        fingers.append(join([cone(a, b, ra * size, rb * size)
                             for a, b, ra, rb in zip(joints, joints[1:], radii, radii[1:])], 0.0))
    thumb = join([cone(at(0.020, 0.022, 0.004), at(0.052, 0.046, 0.012), 0.0160 * size, 0.0130 * size),
                  cone(at(0.052, 0.046, 0.012), at(0.088, 0.050, 0.020), 0.0125 * size, 0.0095 * size)], 0.004)
    return join([join([*shapes, thumb], 0.014), join(fingers, 0.0015)], 0.008)


def folds(center, axis, spread, count, depth):
    """Cloth creases: rings around a joint, uneven so they do not look like a spring."""
    center, axis = vec(*center), vec(*axis)
    axis = axis / np.linalg.norm(axis)

    def field(points):
        offset = points - center
        along = offset @ axis
        skew = offset[:, 0] * 14 + offset[:, 1] * 19
        wave = np.sin(along * count + skew) + 0.5 * np.sin(along * count * 1.7 - skew * 1.3 + 1.1)
        return depth * wave * np.exp(-((along / spread) ** 2))

    return field


def leg_shape(body, top, knee, hem, hem_height):
    end = body.ankle + vec(0, 0, hem_height - body.ankle[2])
    leg = tube([(*body.hip, top), (*(body.hip * 0.5 + body.knee * 0.5 + vec(0.002, -0.006, 0)), (top + knee) / 2 + 0.006),
                (*body.knee, knee), (*(body.knee * 0.5 + end * 0.5 + vec(0, 0.010, 0)), (knee + hem) / 2 + 0.003),
                (*end, hem)])
    floor = lambda points: hem_height - points[:, 2]
    return keep(leg, floor, 0.006)


def trousers_shape(body, width, hem_height):
    pelvis = loft([(0.74, 0.100, 0.085, 0.004), (0.80, width, 0.106, 0.006), (0.88, width + 0.004, 0.106, 0.004),
                   (0.98, width - 0.012, 0.094, 0.0)])
    leg = mirror(leg_shape(body, 0.070, 0.061, 0.060, hem_height))
    shape = join([pelvis, leg], 0.022)
    creases = [folds(body.knee, (0, 0, 1), 0.050, 120, 0.0022),
               folds(body.ankle + vec(0, 0, 0.055), (0, 0, 1), 0.045, 135, 0.0030),
               folds(body.hip - vec(0, 0, 0.03), (0.4, 0, 1), 0.040, 110, 0.0016)]

    def field(points):
        flipped = points.copy()
        flipped[:, 0] = np.abs(flipped[:, 0])
        return sum(crease(flipped) for crease in creases)

    return bend(shape, field)


def shoe_shapes(body, slim):
    x = body.ankle[0]
    ground = lambda points: 0.016 - points[:, 2]
    foot = join([tube([(x, 0.046, 0.046, 0.040 * slim), (x + 0.002, 0.005, 0.050, 0.041 * slim),
                       (x + 0.006, -0.060, 0.038, 0.044 * slim), (x + 0.009, -0.118, 0.030, 0.037 * slim)]),
                 cone((x, 0.024, 0.070), (x, 0.020, 0.115), 0.046 * slim, 0.045 * slim)], 0.030)
    upper = keep(foot, ground, 0.004)

    def footprint(points):
        samples = tube([(x, 0.046, 0.0, 0.046 * slim), (x + 0.004, -0.010, 0.0, 0.043 * slim),
                        (x + 0.007, -0.062, 0.0, 0.050 * slim), (x + 0.009, -0.120, 0.0, 0.043 * slim)], 6)
        flat = points.copy()
        flat[:, 2] = 0
        return samples(flat)

    slab = lambda points: np.abs(points[:, 2] - 0.0135) - 0.0135
    return mirror(upper), mirror(keep(footprint, slab, 0.008))


# ---------------------------------------------------------------- clothes

def sleeve_shape(body, top, middle, end, reach):
    stop = body.wrist + (body.wrist - body.elbow) * reach
    sleeve = tube([(*body.shoulder, top), (*(body.shoulder * 0.5 + body.elbow * 0.5), (top + middle) / 2),
                   (*body.elbow, middle), (*(body.elbow * 0.45 + stop * 0.55), (middle + end) / 2 + 0.003), (*stop, end)])
    axis = body.wrist - body.elbow
    axis = axis / np.linalg.norm(axis)
    sleeve = keep(sleeve, lambda points: (points - stop) @ axis, 0.006)
    return bend(sleeve, lambda points: folds(body.elbow, axis, 0.050, 115, 0.0030)(points)
                + folds(body.elbow * 0.4 + stop * 0.6, axis, 0.040, 130, 0.0018)(points)), stop, axis


def band(surface, outer, inner, region):
    """A strip lying on a surface, such as a strap, a zipper or a pocket."""
    shell = lambda points: np.maximum(surface(points) - outer, -(surface(points) + inner))
    return keep(shell, region, 0.004)


def player_parts(random):
    body = make_body(0.165)
    skin, jacket_color, trousers_color = 0xDB9C76, 0xF0A23C, 0x2C3550
    torso = loft([(0.735, 0.148, 0.112, 0.004), (0.77, 0.158, 0.120, 0.004), (0.86, 0.163, 0.120, 0.002),
                  (0.98, 0.162, 0.116, 0.000), (1.10, 0.170, 0.119, -0.002), (1.20, 0.176, 0.120, 0.002),
                  (1.28, 0.160, 0.106, 0.010), (1.335, 0.108, 0.082, 0.016), (1.375, 0.070, 0.066, 0.016)])
    sleeve, cuff_end, cuff_axis = sleeve_shape(body, 0.066, 0.056, 0.047, 0.02)
    jacket = join([keep(torso, lambda points: 0.753 - points[:, 2], 0.004), mirror(sleeve)], 0.040)
    jacket = bend(jacket, folds((0, 0, 0.83), (0.25, 0, 1), 0.060, 85, 0.0034))
    opening = tube([(0, -0.150, 1.300, 0.018), (0, -0.075, 1.370, 0.046), (0, 0.010, 1.420, 0.062)])
    jacket = cut(jacket, opening, 0.010)
    hood = tube([(-0.052, -0.066, 1.318, 0.016), (-0.086, -0.018, 1.352, 0.024), (-0.074, 0.060, 1.372, 0.034),
                 (0, 0.100, 1.366, 0.043), (0.074, 0.060, 1.372, 0.034), (0.086, -0.018, 1.352, 0.024),
                 (0.052, -0.066, 1.318, 0.016)], 6)
    jacket = join([jacket, bend(hood, folds((0, 0.09, 1.36), (1, 0, 0.3), 0.09, 60, 0.0030))], 0.014)
    front = lambda points: points[:, 1] + 0.02
    zipper = band(jacket, 0.0035, 0.004, lambda points: np.maximum(np.abs(points[:, 0]) - 0.0065,
                  np.maximum(front(points), np.maximum(points[:, 2] - 1.300, 0.742 - points[:, 2]))))
    pockets = mirror(band(jacket, 0.0040, 0.004, lambda points: np.maximum(
        rounded_box((0.092, -0.115, 0.865), (0.034, 0.080, 0.040), 0.010)(points), front(points))))
    hem = band(torso, 0.0110, 0.014, lambda points: np.abs(points[:, 2] - 0.752) - 0.020)
    cuff = mirror(cone(cuff_end - cuff_axis * 0.026, cuff_end + cuff_axis * 0.006, 0.0575, 0.0520))
    shirt = join([tube([(0, 0.016, 1.270, 0.064), (0, 0.014, 1.345, 0.0585)]),
                  tube([(0, -0.052, 1.337, 0.010), (0.052, 0.010, 1.352, 0.010), (0, 0.070, 1.366, 0.010),
                        (-0.052, 0.010, 1.352, 0.010), (0, -0.052, 1.337, 0.010)], 8)], 0.004)
    strap = mirror(band(join([torso, mirror(cone(body.shoulder, body.elbow, 0.066, 0.056))], 0.040), 0.0125, 0.002,
                        lambda points: np.maximum(np.abs(points[:, 0] - 0.098 - 0.10 * (points[:, 2] - 1.15)) - 0.0185,
                                                  0.955 - points[:, 2])))
    pack = join([bend(rounded_box((0, 0.200, 1.085), (0.128, 0.072, 0.168), 0.050),
                      folds((0, 0.2, 0.98), (0.2, 0, 1), 0.07, 70, 0.0020)),
                 rounded_box((0, 0.262, 1.025), (0.098, 0.036, 0.086), 0.026)], 0.008)
    seam = lambda points: np.abs(points[:, 2] - 1.170 - 0.25 * (points[:, 1] - 0.2)) - 0.0035
    pack = cut(pack, keep(seam, lambda points: 0.19 - points[:, 1]), 0.004)
    handle = tube([(-0.030, 0.165, 1.245, 0.007), (-0.022, 0.160, 1.278, 0.007), (0.022, 0.160, 1.278, 0.007),
                   (0.030, 0.165, 1.245, 0.007)])
    buckle = join([rounded_box((0, 0.300, 1.090), (0.080, 0.008, 0.007), 0.004),
                   rounded_box((0, 0.302, 1.040), (0.022, 0.006, 0.016), 0.004)], 0)
    upper, sole = shoe_shapes(body, 1.0)
    face = (-0.15, -0.17, 1.27), (0.15, 0.16, 1.72)
    hands = mirror(hand_shape(body, 1.10))
    return body, [
        Part("head", head_shape(0.082, 0.0), *face, 0.0030, 2900, skin_color(skin, 0xCF6F52), "skin", "head", 0.0025),
        Part("lips", lips_shape(0.95), (-0.045, -0.13, 1.45), (0.045, -0.075, 1.495), 0.0016, 160, 0xB5654F, "skin", "head", 0.0015),
        Part("brows", brows_shape(1.15, 0.0), (-0.09, -0.14, 1.57), (0.09, -0.08, 1.61), 0.0018, 140, 0x2E1F1A, "hair", "head", 0.002),
        Part("hair", short_hair(random), (-0.17, -0.19, 1.44), (0.17, 0.18, 1.76), 0.0040, 2400, hair_color(0x2A1B15, 0x5E3C29), "hair", "head", 0.003),
        Part("jacket", jacket, (-0.50, -0.19, 0.71), (0.50, 0.19, 1.46), 0.0075, 2400, jacket_color, "cloth", "jacket"),
        Part("hem", hem, (-0.19, -0.16, 0.71), (0.19, 0.16, 0.80), 0.0060, 360, 0xB56F22, "cloth", "jacket"),
        Part("cuffs", cuff, (-0.51, -0.12, 0.82), (0.51, 0.14, 1.02), 0.0055, 220, 0xB56F22, "cloth", "jacket"),
        Part("zipper", zipper, (-0.02, -0.15, 0.73), (0.02, 0.0, 1.32), 0.0036, 160, 0x5A3A1C, "cloth", "jacket"),
        Part("pockets", pockets, (-0.14, -0.15, 0.81), (0.14, -0.01, 0.92), 0.0036, 320, 0xD98C2C, "cloth", "jacket"),
        Part("shirt", shirt, (-0.08, -0.08, 1.20), (0.08, 0.10, 1.42), 0.0045, 260, 0xEDE6D8, "cloth", "jacket"),
        Part("straps", strap, (-0.16, -0.17, 0.93), (0.16, 0.17, 1.40), 0.0050, 480, 0x5E2B2D, "cloth", "jacket"),
        Part("pack", pack, (-0.16, 0.10, 0.89), (0.16, 0.32, 1.28), 0.0065, 800, 0x8A3F3F, "cloth", "chest"),
        Part("pack-trim", join([handle, buckle]), (-0.10, 0.14, 1.01), (0.10, 0.33, 1.30), 0.0036, 240, 0xD9B36A, "cloth", "chest", 0.002),
        Part("trousers", trousers_shape(body, 0.134, 0.075), (-0.20, -0.13, 0.05), (0.20, 0.14, 1.0), 0.0085, 1200, trousers_color, "cloth", "trousers"),
        Part("shoes", upper, (-0.17, -0.18, 0.0), (0.17, 0.11, 0.18), 0.0055, 640, 0xB8453C, "leather", "foot"),
        Part("soles", sole, (-0.17, -0.19, -0.01), (0.17, 0.12, 0.04), 0.0055, 320, 0xF1EBDD, "leather", "foot"),
        Part("hands", hands, (-0.64, -0.19, 0.66), (0.64, 0.12, 0.98), 0.0030, 1300, skin, "skin", "hand", 0.002),
    ]


def marta_parts(random):
    body = make_body(0.148)
    skin, coat_color, trousers_color = 0xB97F5D, 0x2F8F63, 0x3A3444
    torso = loft([(0.60, 0.182, 0.140, 0.006), (0.70, 0.172, 0.132, 0.006), (0.82, 0.160, 0.120, 0.006),
                  (0.93, 0.142, 0.106, 0.002), (1.01, 0.134, 0.100, 0.000), (1.10, 0.146, 0.106, -0.004),
                  (1.20, 0.155, 0.110, 0.000), (1.28, 0.143, 0.098, 0.010), (1.335, 0.100, 0.078, 0.016),
                  (1.372, 0.066, 0.062, 0.016)])
    pleats = lambda points: (0.0030 * np.sin(np.arctan2(points[:, 1], points[:, 0]) * 9 + 0.6)
                             * smoothstep(0.92, 0.62, points[:, 2]) * (points[:, 2] < 0.95))
    hollow = lambda points: np.maximum(torso(points) + 0.014, points[:, 2] - 0.66)
    sleeve, cuff_end, cuff_axis = sleeve_shape(body, 0.058, 0.049, 0.045, 0.0)
    slit = lambda points: np.maximum(np.abs(points[:, 0] - 0.018) - 0.006 - 0.10 * np.maximum(0.80 - points[:, 2], 0),
                                     np.maximum(points[:, 2] - 0.80, points[:, 1] + 0.03))
    coat = cut(cut(bend(torso, pleats), hollow, 0.006), slit, 0.008)
    coat = join([coat, mirror(sleeve)], 0.036)
    opening = tube([(0, -0.150, 1.215, 0.010), (0, -0.090, 1.320, 0.040), (0, 0.004, 1.420, 0.060)])
    coat = cut(coat, opening, 0.008)
    collar = tube([(-0.034, -0.112, 1.250, 0.013), (-0.066, -0.068, 1.335, 0.019), (-0.068, 0.030, 1.385, 0.019),
                   (0, 0.082, 1.400, 0.020), (0.068, 0.030, 1.385, 0.019), (0.066, -0.068, 1.335, 0.019),
                   (0.034, -0.112, 1.250, 0.013)], 6)
    lapel_axes = [vec(0.94, 0.0, -0.34), vec(0.0, 1.0, 0.0), vec(0.34, 0.0, 0.94)]
    lapels = mirror(band(torso, 0.0105, 0.004, lambda points: np.maximum(
        rounded_box((0.052, -0.110, 1.215), (0.024, 0.080, 0.080), 0.010, lapel_axes)(points), points[:, 1] + 0.03)))
    collar = join([collar, lapels], 0.010)
    belt = band(torso, 0.0125, 0.006, lambda points: np.abs(points[:, 2] - 0.985) - 0.0200)
    buckle = cut(rounded_box((0.018, -0.114, 0.985), (0.028, 0.009, 0.026), 0.006),
                 rounded_box((0.018, -0.125, 0.985), (0.015, 0.012, 0.013), 0.004), 0.002)
    buttons = join([ellipsoid((0.018, y, z), (0.0115, 0.006, 0.0115))
                    for y, z in [(-0.1110, 1.115), (-0.1070, 1.050), (-0.1130, 0.905), (-0.1190, 0.840)]])
    cuff = mirror(cone(cuff_end - cuff_axis * 0.040, cuff_end + cuff_axis * 0.004, 0.0565, 0.0545))
    shirt = join([tube([(0, 0.014, 1.230, 0.070), (0, 0.014, 1.330, 0.0580), (0, 0.012, 1.395, 0.0555)]),
                  ellipsoid((0, -0.045, 1.250), (0.055, 0.050, 0.070))], 0.03)
    earrings = mirror(sphere((0.108, 0.008, 1.503), 0.0075))
    upper, sole = shoe_shapes(body, 0.94)
    shaft = mirror(cone(body.ankle + vec(0, 0, 0.02), body.ankle + vec(0, -0.008, 0.150), 0.050, 0.056))
    boots = join([upper, shaft], 0.020)
    face = (-0.15, -0.17, 1.27), (0.15, 0.16, 1.72)
    hands = mirror(hand_shape(body, 1.0))
    return body, [
        Part("head", head_shape(0.076, 1.0), *face, 0.0030, 2800, skin_color(skin, 0xB0583F), "skin", "head", 0.0025),
        Part("lips", lips_shape(1.15), (-0.045, -0.13, 1.45), (0.045, -0.075, 1.495), 0.0016, 180, 0x9A4238, "skin", "head", 0.0015),
        Part("brows", brows_shape(0.80, 0.002), (-0.09, -0.14, 1.57), (0.09, -0.08, 1.61), 0.0018, 140, 0x1F1714, "hair", "head", 0.002),
        Part("hair", long_hair(random), (-0.20, -0.19, 1.15), (0.20, 0.22, 1.76), 0.0048, 2700, hair_color(0x1C1310, 0x4A2F24), "hair", "hair", 0.0035),
        Part("earrings", earrings, (-0.12, -0.01, 1.49), (0.12, 0.03, 1.515), 0.0022, 80, 0xE8C15A, "leather", "head", 0.002),
        Part("coat", coat, (-0.50, -0.19, 0.57), (0.50, 0.19, 1.42), 0.0060, 3150, coat_color, "cloth", "jacket"),
        Part("collar", collar, (-0.11, -0.16, 1.12), (0.11, 0.12, 1.44), 0.0050, 600, 0x257650, "cloth", "jacket"),
        Part("belt", belt, (-0.17, -0.14, 0.95), (0.17, 0.14, 1.02), 0.0050, 400, 0x5B3A27, "leather", "jacket"),
        Part("trim", join([buckle, buttons]), (-0.02, -0.14, 0.82), (0.06, -0.09, 1.14), 0.0026, 380, 0xE8C15A, "leather", "jacket", 0.002),
        Part("cuffs", cuff, (-0.51, -0.12, 0.82), (0.51, 0.14, 1.02), 0.0055, 220, 0x257650, "cloth", "jacket"),
        Part("shirt", shirt, (-0.09, -0.12, 1.14), (0.09, 0.10, 1.47), 0.0050, 260, 0xF0E4D2, "cloth", "jacket"),
        Part("trousers", trousers_shape(body, 0.126, 0.110), (-0.20, -0.13, 0.08), (0.20, 0.14, 1.0), 0.0085, 850, trousers_color, "cloth", "trousers"),
        Part("boots", boots, (-0.17, -0.18, 0.0), (0.17, 0.11, 0.31), 0.0055, 800, 0x6B4229, "leather", "boot"),
        Part("soles", sole, (-0.17, -0.19, -0.01), (0.17, 0.12, 0.04), 0.0055, 300, 0x2B1C15, "leather", "foot"),
        Part("hands", hands, (-0.64, -0.19, 0.66), (0.64, 0.12, 0.98), 0.0030, 1300, skin, "skin", "hand", 0.002),
    ]


PEOPLE = {
    "player": {"parts": player_parts, "iris": 0x5A3A22, "scale": 0.98, "seed": 7},
    "marta": {"parts": marta_parts, "iris": 0x3A2417, "scale": 0.955, "seed": 11},
}
