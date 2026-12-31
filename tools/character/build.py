"""Builds one character and saves it as .glb.

blender --background --factory-startup --python tools/character/build.py -- player public/models/player.glb
An optional third argument saves the .blend file, for previews.
"""
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import bpy
import numpy as np
import openvdb
from mathutils import Vector
from mathutils.bvhtree import BVHTree

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).parent))
from parts import EYE, EYE_RADIUS, PEOPLE, srgb  # noqa: E402
from rig import FPS, animate, build_armature, weigh  # noqa: E402
from sdf import gradient, project, smoothstep, vec  # noqa: E402

ROUGHNESS = {"skin": 0.62, "hair": 0.55, "cloth": 0.88, "leather": 0.50, "eye": 0.18}
HEAD_SIZE = 0.13


def evaluate(shape, points, pool):
    """Small blocks fit in the processor cache and run side by side."""
    blocks = np.array_split(points, max(1, len(points) // 12000))
    return np.concatenate(list(pool.map(shape, blocks)))


def sample(shape, low, high, voxel, pool):
    """Distances on a grid. A coarse pass first finds the cells near the surface; only those get exact values."""
    size = np.ceil((np.array(high) - low) / voxel).astype(int) + 1
    stride = 4
    coarse = [np.arange(0, count + stride, stride) for count in size]
    corners = np.stack(np.meshgrid(*coarse, indexing="ij"), axis=-1).reshape(-1, 3)
    rough = evaluate(shape, corners * voxel + low, pool).reshape([len(axis) for axis in coarse])
    nearest = np.ix_(*[(np.arange(count) + stride // 2) // stride for count in size])
    values = rough[nearest].astype(np.float64)
    near = np.abs(values) < stride * voxel * 2.2
    index = np.argwhere(near)
    values[tuple(index.T)] = evaluate(shape, index * voxel + low, pool)
    return values


def sample_part(part, pool):
    return sample(part.shape, np.array(part.low, dtype=float), np.array(part.high, dtype=float), part.voxel, pool)


def mesh_part(part, values):
    low = np.array(part.low, dtype=float)
    grid = openvdb.FloatGrid(1.0)
    grid.gridClass = openvdb.GridClass.LEVEL_SET
    grid.copyFromArray(values.astype(np.float32))
    points, quads = grid.convertToQuads(0.0)
    if len(quads) == 0:
        raise RuntimeError(f"{part.name}: empty shape")
    points = points.astype(np.float64) * part.voxel + low
    points, faces = simplify(points, quads.astype(int), part.triangles, part.name not in ("hair",))
    points = project(part.shape, points)
    a, b, c = (points[faces[:, i]] for i in range(3))
    if np.einsum("ij,ij->i", a, np.cross(b, c)).sum() < 0:
        faces = faces[:, ::-1]
    normals = gradient(part.shape, points, part.normal_step)
    normals /= np.maximum(np.linalg.norm(normals, axis=1, keepdims=True), 1e-9)
    # Simplifying can fold a few triangles over; turned inwards they would show up as holes.
    a, b, c = (points[faces[:, i]] for i in range(3))
    folded = np.einsum("ij,ij->i", np.cross(b - a, c - a), normals[faces].sum(axis=1)) < 0
    faces = np.where(folded[:, None], faces[:, ::-1], faces)
    color = part.color(points) if callable(part.color) else np.tile(srgb(part.color), (len(points), 1))
    return points, faces, normals, color


def simplify(points, quads, triangles, symmetric):
    mesh = bpy.data.meshes.new("raw")
    mesh.from_pydata(points.tolist(), [], quads.tolist())
    raw = bpy.data.objects.new("raw", mesh)
    bpy.context.collection.objects.link(raw)
    modifier = raw.modifiers.new("simplify", "DECIMATE")
    modifier.ratio = min(1.0, triangles / (2 * len(quads)))
    modifier.use_symmetry = symmetric
    modifier.symmetry_axis = "X"
    result = raw.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    result.calc_loop_triangles()
    vertices = np.empty(len(result.vertices) * 3)
    result.vertices.foreach_get("co", vertices)
    faces = np.empty(len(result.loop_triangles) * 3, dtype=np.int32)
    result.loop_triangles.foreach_get("vertices", faces)
    bpy.data.objects.remove(raw)
    return vertices.reshape(-1, 3), faces.reshape(-1, 3)


def eyeball(sign, iris):
    """Ball whose rings are centred on the pupil, so the iris edge is a clean circle."""
    rings = [0, 15, 17, 38, 42, 58, 80, 115]
    colors = [0x0B0908, 0x0B0908, iris, iris, 0xDDD5CA, 0xDDD5CA, 0xCFC6BA, 0xCFC6BA]
    segments = 16
    look = vec(sign * 0.05, -1.0, -0.02)
    look /= np.linalg.norm(look)
    right = np.cross(look, vec(0, 0, 1))
    right /= np.linalg.norm(right)
    up = np.cross(right, look)
    normals, shades, faces = [], [], []
    for ring, shade in zip(rings, colors):
        for step in range(segments):
            around, away = 2 * np.pi * step / segments, np.radians(ring)
            normals.append(look * np.cos(away) + (right * np.cos(around) + up * np.sin(around)) * np.sin(away))
            shades.append(srgb(shade))
    for ring in range(len(rings) - 1):
        for step in range(segments):
            a, b = ring * segments + step, ring * segments + (step + 1) % segments
            c, d = a + segments, b + segments
            if ring:
                faces.append((a, b, c))
            faces.append((b, d, c))
    normals, faces = np.array(normals), np.array(faces)
    points = normals * EYE_RADIUS + vec(sign * EYE[0], EYE[1], EYE[2])
    a, b, c = (points[faces[:, i]] for i in range(3))
    if np.einsum("ij,ij->i", normals[faces[:, 0]], np.cross(b - a, c - a)).sum() < 0:
        faces = faces[:, ::-1]
    return points, faces, normals, np.array(shades)


def occlusion(points, normals, faces, random):
    """How hidden each vertex is, from 0 (open) to 1: gives soft contact shadows at any distance."""
    floor = np.array([(-3, -3, -0.002), (3, -3, -0.002), (3, 3, -0.002), (-3, 3, -0.002)])
    base = len(points)
    tree = BVHTree.FromPolygons(np.vstack([points, floor]).tolist(),
                                [*faces.tolist(), (base, base + 1, base + 2), (base, base + 2, base + 3)])
    rays = random.normal(size=(40, 3))
    rays /= np.linalg.norm(rays, axis=1, keepdims=True)
    result = np.zeros(len(points))
    for index, (point, normal) in enumerate(zip(points, normals)):
        directions = rays + normal * 1.02
        origin = Vector(point + normal * 0.004)
        for direction in directions:
            hit = tree.ray_cast(origin, Vector(direction), 0.22)[3]
            if hit is not None:
                result[index] += 1 - hit / 0.22
    return result / len(rays)


def enlarge_head(points):
    """A head slightly bigger than real life keeps the face readable from the game camera."""
    neck = vec(0, 0.012, 1.400)
    amount = HEAD_SIZE * smoothstep(1.37, 1.45, points[:, 2])
    return points + (points - neck) * amount[:, None]


def make_material(name):
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    nodes = material.node_tree.nodes
    shader = next(node for node in nodes if node.type == "BSDF_PRINCIPLED")
    shader.inputs["Roughness"].default_value = ROUGHNESS[name]
    shader.inputs["Metallic"].default_value = 0.0
    attribute = nodes.new("ShaderNodeVertexColor")
    attribute.layer_name = "Color"
    material.node_tree.links.new(attribute.outputs["Color"], shader.inputs["Base Color"])
    material.use_backface_culling = True
    return material


def main():
    arguments = sys.argv[sys.argv.index("--") + 1:]
    name, output = arguments[0], arguments[1]
    person = PEOPLE[name]
    random = np.random.default_rng(person["seed"])
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.render.fps = FPS
    started = time.time()
    body, parts = person["parts"](random)

    # The heavy maths runs in parallel; Blender itself only accepts calls from the main thread.
    with ThreadPoolExecutor(max_workers=5) as pool:
        grids = [sample_part(part, pool) for part in parts]
    chunks = []
    for part, grid in zip(parts, grids):
        points, faces, normals, color = mesh_part(part, grid)
        weights = weigh(part.weights, points, body)
        if part.weights in ("head", "hair"):
            points = enlarge_head(points)
        chunks.append((part.material, weights, points, faces, normals, color))
        print(f"  {part.name:10} {len(faces):5} triangles", flush=True)
    for sign in (-1, 1):
        points, faces, normals, color = eyeball(sign, person["iris"])
        chunks.append(("eye", {"head": np.ones(len(points))}, enlarge_head(points), faces, normals, color))

    starts = np.cumsum([0] + [len(chunk[2]) for chunk in chunks])
    points = np.vstack([chunk[2] for chunk in chunks])
    normals = np.vstack([chunk[4] for chunk in chunks])
    # Hems look down and would drag a dark, jagged shade up the cloth.
    cloth = np.concatenate([np.full(len(chunk[2]), chunk[0] == "cloth") for chunk in chunks])
    normals[cloth, 2] = np.maximum(normals[cloth, 2], -0.25)
    normals /= np.linalg.norm(normals, axis=1, keepdims=True)
    colors = np.vstack([chunk[5] for chunk in chunks])
    faces = np.vstack([chunk[3] + start for chunk, start in zip(chunks, starts)])
    hidden = occlusion(points, normals, faces, random)
    # Skin gets softer shadows than cloth, or the face turns too harsh.
    depth = np.concatenate([np.full(len(chunk[2]), 0.36 if chunk[0] == "skin" else 0.75) for chunk in chunks])
    colors = colors * (1 - depth * np.clip(hidden * 1.25, 0, 1))[:, None]

    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(points.tolist(), [], faces.tolist())
    names = sorted({chunk[0] for chunk in chunks})
    for material in names:
        mesh.materials.append(make_material(material))
    slots = np.concatenate([np.full(len(chunk[3]), names.index(chunk[0])) for chunk in chunks])
    mesh.polygons.foreach_set("material_index", slots.astype(np.int32))
    mesh.polygons.foreach_set("use_smooth", np.ones(len(faces), dtype=bool))
    layer = mesh.color_attributes.new("Color", "FLOAT_COLOR", "POINT")
    layer.data.foreach_set("color", np.hstack([colors, np.ones((len(colors), 1))]).astype(np.float32).ravel())
    mesh.color_attributes.active_color = layer
    mesh.normals_split_custom_set_from_vertices(normals.tolist())

    model = bpy.data.objects.new(f"{name}-body", mesh)
    bpy.context.collection.objects.link(model)
    rig = build_armature(name, body)
    for start, chunk in zip(starts, chunks):
        for bone, weights in chunk[1].items():
            group = model.vertex_groups.get(bone) or model.vertex_groups.new(name=bone)
            for index in np.flatnonzero(weights > 0.004):
                group.add([int(start + index)], float(weights[index]), "REPLACE")
    model.parent = rig
    modifier = model.modifiers.new("skeleton", "ARMATURE")
    modifier.object = rig
    rig.scale = (person["scale"],) * 3
    actions = animate(rig, body)
    rig.animation_data.action = actions["idle"]
    bpy.context.view_layer.update()

    Path(output).parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=output, export_format="GLB", export_yup=True, export_animations=True,
                              export_animation_mode="ACTIONS", export_force_sampling=True, export_skins=True,
                              export_vertex_color="MATERIAL", export_texcoords=False, export_tangents=False,
                              export_normals=True, export_optimize_animation_size=True)
    if len(arguments) > 2:
        bpy.ops.wm.save_as_mainfile(filepath=arguments[2])
    print(f"{name}: {len(faces)} triangles, {len(points)} vertices, "
          f"{Path(output).stat().st_size / 1024:.0f} KB, {time.time() - started:.0f}s")


main()
