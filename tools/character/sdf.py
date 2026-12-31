"""Smooth solid shapes described by signed distance: negative inside, zero on the surface.

Every shape is a function that takes an (N, 3) array of points and returns N distances.
"""
import numpy as np


def vec(*values):
    return np.array(values, dtype=np.float64)


def ellipsoid(center, radii):
    center, radii = vec(*center), vec(*radii)

    def shape(points):
        offset = points - center
        near = np.linalg.norm(offset / radii, axis=1)
        far = np.linalg.norm(offset / (radii * radii), axis=1)
        return near * (near - 1.0) / np.maximum(far, 1e-9)

    return shape


def sphere(center, radius):
    center = vec(*center)
    return lambda points: np.linalg.norm(points - center, axis=1) - radius


def rounded_box(center, half, radius, axes=None):
    center, half = vec(*center), vec(*half) - radius
    axes = np.eye(3) if axes is None else np.array(axes, dtype=np.float64)

    def shape(points):
        local = np.abs((points - center) @ axes.T) - half
        outside = np.linalg.norm(np.maximum(local, 0.0), axis=1)
        return outside + np.minimum(local.max(axis=1), 0.0) - radius

    return shape


def cone(start, end, start_radius, end_radius):
    start, end = vec(*start), vec(*end)
    axis = end - start
    length = max(axis @ axis, 1e-12)

    def shape(points):
        t = np.clip((points - start) @ axis / length, 0.0, 1.0)
        nearest = start + t[:, None] * axis
        return np.linalg.norm(points - nearest, axis=1) - (start_radius + t * (end_radius - start_radius))

    return shape


def spline(keys, count):
    """Smooth curve through the keys (Catmull-Rom), sampled at `count` positions."""
    keys = np.array(keys, dtype=np.float64)
    padded = np.vstack([2 * keys[0] - keys[1], keys, 2 * keys[-1] - keys[-2]])
    position = np.linspace(0, len(keys) - 1, count)
    index = np.minimum(position.astype(int), len(keys) - 2)
    t = (position - index)[:, None]
    a, b, c, d = (padded[index + offset] for offset in range(4))
    return 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t**2 + (3 * b - a - 3 * c + d) * t**3)


def tube(keys, steps=4):
    """Tapered tube through keys of (x, y, z, radius)."""
    samples = spline(keys, (len(keys) - 1) * steps + 1)
    segments = [cone(a[:3], b[:3], a[3], b[3]) for a, b in zip(samples[:-1], samples[1:])]
    low = samples[:, :3].min(axis=0) - samples[:, 3].max()
    high = samples[:, :3].max(axis=0) + samples[:, 3].max()

    def shape(points):
        # Far from the tube, the distance to its bounding box is enough and much cheaper.
        gap = np.linalg.norm(np.maximum(np.maximum(low - points, points - high), 0.0), axis=1)
        result = gap + 0.01
        close = gap < 0.02
        if close.any():
            result[close] = np.min([segment(points[close]) for segment in segments], axis=0)
        return result

    return shape


def loft(keys, power=2.4):
    """Vertical body with keys of (z, half width, half depth, center y)."""
    samples = spline(sorted(keys), 200)

    def shape(points):
        z = points[:, 2]
        width, depth, middle = (np.interp(z, samples[:, 0], samples[:, i]) for i in (1, 2, 3))
        ratio = (np.abs(points[:, 0] / width) ** power + np.abs((points[:, 1] - middle) / depth) ** power) ** (1 / power)
        side = (ratio - 1.0) * np.minimum(width, depth)
        return np.maximum(side, np.maximum(samples[0, 0] - z, z - samples[-1, 0]))

    return shape


def smooth_min(a, b, k):
    if k <= 0:
        return np.minimum(a, b)
    blend = np.maximum(k - np.abs(a - b), 0.0) / k
    return np.minimum(a, b) - blend * blend * k * 0.25


def join(shapes, k=0.0):
    def shape(points):
        result = shapes[0](points)
        for other in shapes[1:]:
            result = smooth_min(result, other(points), k)
        return result

    return shape


def cut(shape, tool, k=0.0):
    return lambda points: -smooth_min(-shape(points), tool(points), k)


def keep(shape, region, k=0.0):
    return lambda points: -smooth_min(-shape(points), -region(points), k)


def grow(shape, amount):
    return lambda points: shape(points) - amount


def bend(shape, field):
    """Adds `field(points)` to the distance: negative values push the surface out."""
    return lambda points: shape(points) + field(points)


def mirror(shape):
    """The same shape on both sides of the body."""

    def mirrored(points):
        flipped = points.copy()
        flipped[:, 0] = np.abs(flipped[:, 0])
        return shape(flipped)

    return mirrored


def smoothstep(low, high, value):
    t = np.clip((value - low) / (high - low), 0.0, 1.0)
    return t * t * (3 - 2 * t)


def gradient(shape, points, step):
    result = np.empty_like(points)
    for axis in range(3):
        offset = np.zeros(3)
        offset[axis] = step
        result[:, axis] = shape(points + offset) - shape(points - offset)
    return result / (2 * step)


def project(shape, points, step=0.001, rounds=3):
    """Moves points onto the surface."""
    points = points.copy()
    for _ in range(rounds):
        slope = gradient(shape, points, step)
        move = shape(points)[:, None] * slope / np.maximum((slope * slope).sum(axis=1), 0.05)[:, None]
        length = np.linalg.norm(move, axis=1, keepdims=True)
        points -= move * np.minimum(1.0, 0.004 / np.maximum(length, 1e-9))
    return points
