"""Skeleton, skin weights and the two animations (standing and walking)."""
import bpy
import numpy as np
from mathutils import Matrix, Quaternion, Vector

from sdf import smoothstep, vec

FPS = 30
IDLE_FRAMES = 120
WALK_FRAMES = 18


def bone_table(body):
    chest, neck, head = vec(0, 0.010, 1.130), vec(0, 0.018, 1.345), vec(0, 0.008, 1.440)
    bones = [("hips", None, vec(0, 0.004, 0.84), vec(0, 0.004, 0.97)), ("spine", "hips", vec(0, 0.004, 0.97), chest),
             ("chest", "spine", chest, neck), ("neck", "chest", neck, head), ("head", "neck", head, vec(0, 0.008, 1.70))]
    for side, sign in (("L", 1), ("R", -1)):
        flip = vec(sign, 1, 1)
        tip = body.wrist + 0.7 * (body.wrist - body.elbow)
        bones += [(f"shoulder.{side}", "chest", vec(0.03, 0.012, 1.310) * flip, body.shoulder * flip),
                  (f"upper_arm.{side}", f"shoulder.{side}", body.shoulder * flip, body.elbow * flip),
                  (f"forearm.{side}", f"upper_arm.{side}", body.elbow * flip, body.wrist * flip),
                  (f"hand.{side}", f"forearm.{side}", body.wrist * flip, tip * flip),
                  (f"thigh.{side}", "hips", body.hip * flip, body.knee * flip),
                  (f"shin.{side}", f"thigh.{side}", body.knee * flip, body.ankle * flip),
                  (f"foot.{side}", f"shin.{side}", body.ankle * flip, (body.ankle + vec(0, -0.12, -0.05)) * flip)]
    return bones


def build_armature(name, body):
    armature = bpy.data.armatures.new(name)
    rig = bpy.data.objects.new(name, armature)
    bpy.context.collection.objects.link(rig)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode="EDIT")
    for bone_name, parent, start, end in bone_table(body):
        bone = armature.edit_bones.new(bone_name)
        bone.head, bone.tail = Vector(start), Vector(end)
        if parent:
            bone.parent = armature.edit_bones[parent]
    bpy.ops.object.mode_set(mode="OBJECT")
    return rig


# ---------------------------------------------------------------- weights

def weigh(kind, points, body):
    """Returns {bone: weight per point}. Weights always add up to 1."""
    x, y, z = points.T
    ones = np.ones(len(points))
    if kind == "chest":
        return {"chest": ones}
    if kind == "head":
        nod = smoothstep(1.415, 1.465, z + 1.2 * np.maximum(0, -y - 0.02))
        low = smoothstep(1.345, 1.300, z)
        return {"head": nod, "neck": (1 - nod) * (1 - low), "chest": (1 - nod) * low}
    if kind == "hair":
        top = smoothstep(1.25, 1.44, z)
        return {"head": top, "chest": 1 - top}

    left = points * vec(1, 1, 1)
    left[:, 0] = np.abs(x)
    result = {}

    def add(bone, weight):
        for side, mask in (("L", x >= 0), ("R", x < 0)):
            result[f"{bone}.{side}"] = weight * mask

    if kind == "foot":
        add("foot", ones)
        return result
    if kind == "boot":
        shaft = smoothstep(0.095, 0.165, z)
        add("foot", 1 - shaft)
        add("shin", shaft)
        return result
    fore = (body.wrist - body.elbow) / np.linalg.norm(body.wrist - body.elbow)
    if kind == "hand":
        hand = smoothstep(-0.025, 0.012, (left - body.wrist) @ fore)
        add("hand", hand)
        add("forearm", 1 - hand)
        return result
    if kind == "trousers":
        thigh = smoothstep(0.875, 0.755, z)
        shin = smoothstep(0.045, -0.045, z - body.knee[2])
        side = smoothstep(-0.022, 0.022, x)
        for name, share in (("L", side), ("R", 1 - side)):
            result[f"thigh.{name}"] = thigh * (1 - shin) * share
            result[f"shin.{name}"] = thigh * shin * share
        result["hips"] = 1 - thigh
        return result

    # Jacket: the spine by height, the arm by distance to the sleeve, the bottom edge follows the legs.
    upper = (body.elbow - body.shoulder) / np.linalg.norm(body.elbow - body.shoulder)
    along = (left - body.shoulder) @ upper
    axis_gap = np.linalg.norm(left - body.shoulder - np.clip(along, 0, None)[:, None] * upper, axis=1) - 0.060
    arm = smoothstep(-0.030, 0.070, along) * smoothstep(-0.045, 0.030, left[:, 0] - body.shoulder[0] + 0.005 - axis_gap)
    bend = smoothstep(-0.045, 0.045, (left - body.elbow) @ fore)
    collar = smoothstep(0.05, 0.13, left[:, 0]) * smoothstep(1.20, 1.29, z) * (1 - arm)
    trunk = 1 - arm - collar
    spine, chest, neck = smoothstep(0.92, 1.05, z), smoothstep(1.06, 1.20, z), smoothstep(1.37, 1.44, z)
    legs = smoothstep(0.87, 0.66, z) * 0.95
    side = smoothstep(-0.07, 0.07, x)
    add("upper_arm", arm * (1 - bend))
    add("forearm", arm * bend)
    add("shoulder", collar)
    result["hips"] = trunk * (1 - spine) * (1 - legs)
    result["thigh.L"], result["thigh.R"] = trunk * (1 - spine) * legs * side, trunk * (1 - spine) * legs * (1 - side)
    result["spine"] = trunk * spine * (1 - chest)
    result["chest"] = trunk * chest * (1 - neck)
    result["neck"] = trunk * chest * neck
    return result


# ---------------------------------------------------------------- animation

def turn(x=0.0, y=0.0, z=0.0):
    """Rotation in degrees around the body axes. +x leans forward (or swings a limb back)."""
    return (Matrix.Rotation(np.radians(z), 3, "Z") @ Matrix.Rotation(np.radians(y), 3, "Y")
            @ Matrix.Rotation(np.radians(x), 3, "X"))


def pose(rig, turns, shift):
    for bone in rig.pose.bones:
        rest = bone.bone.matrix_local.to_3x3()
        bone.rotation_mode = "QUATERNION"
        rotation = (rest.inverted() @ turns.get(bone.name, Matrix.Identity(3)) @ rest).to_quaternion()
        # Keeps the sign stable between frames, so the player never spins the long way round.
        if bone.rotation_quaternion.dot(rotation) < 0:
            rotation = -rotation
        bone.rotation_quaternion = rotation
    hips = rig.pose.bones["hips"]
    hips.location = hips.bone.matrix_local.to_3x3().inverted() @ Vector(shift)


def leg_turns(body, hip_height, hip_turn, foot_y, foot_z, foot_pitch):
    """Bends hip and knee so the ankle reaches (foot_y, foot_z), seen from the side."""
    def angle(vector):
        return np.arctan2(vector[1], -vector[2])

    thigh, shin = body.knee - body.hip, body.ankle - body.knee
    long, short = np.hypot(*thigh[1:]), np.hypot(*shin[1:])
    target = np.array([0.0, foot_y - body.hip[1], foot_z - (body.hip[2] + hip_height)])
    reach = min(np.hypot(*target[1:]), (long + short) * 0.998)
    open_hip = np.arccos(np.clip((long**2 + reach**2 - short**2) / (2 * long * reach), -1, 1))
    open_knee = np.arccos(np.clip((long**2 + short**2 - reach**2) / (2 * long * short), -1, 1))
    thigh_angle = angle(target) - open_hip
    shin_angle = thigh_angle + np.pi - open_knee
    thigh_turn = np.degrees(thigh_angle - angle(thigh))
    shin_turn = np.degrees(shin_angle - angle(shin))
    return thigh_turn - hip_turn, shin_turn - thigh_turn, foot_pitch - shin_turn


def cycle(keys, phase):
    """Smooth looping curve through (phase, values...) keys."""
    keys = np.array(keys, dtype=float)
    count = len(keys)
    phase %= 1.0
    index = int(np.searchsorted(keys[:, 0], phase, side="right")) - 1

    def key(i):
        row = keys[i % count].copy()
        row[0] += i // count
        return row

    a, b, c, d = (key(index + offset) for offset in (-1, 0, 1, 2))
    span = c[0] - b[0]
    t = (phase - b[0]) / span
    start, end = (c - a) / (c[0] - a[0]) * span, (d - b) / (d[0] - b[0]) * span
    return ((2 * t**3 - 3 * t**2 + 1) * b + (t**3 - 2 * t**2 + t) * start
            + (-2 * t**3 + 3 * t**2) * c + (t**3 - t**2) * end)[1:]


# Phase, ankle y (negative = in front), ankle height, foot pitch (positive = heel up).
STEP = [(0.00, -0.300, 0.105, -14), (0.10, -0.140, 0.085, 0), (0.24, 0.120, 0.088, 4), (0.36, 0.310, 0.150, 34),
        (0.50, 0.360, 0.300, 66), (0.66, 0.110, 0.330, 46), (0.80, -0.190, 0.235, 8), (0.92, -0.335, 0.150, -14)]


def walk_pose(rig, body, phase):
    wave = lambda shift=0.0, times=1: np.cos(2 * np.pi * (phase * times + shift))
    height = -0.030 - 0.020 * wave(-0.22, 2)
    lean, twist, sway = 5.0, 6.0 * wave(), 2.0 * wave(-0.14)
    turns = {
        "hips": turn(lean, sway, twist),
        "spine": turn(3.0, -sway * 0.6, -twist * 0.9),
        "chest": turn(3.0 + 1.0 * wave(-0.1, 2), -sway * 0.4, -twist * 1.0),
        "neck": turn(-3.0, 0, twist * 0.5),
        "head": turn(-6.0 - 1.0 * wave(-0.18, 2), 0, twist * 0.4),
    }
    for side, sign, offset in (("L", 1, 0.0), ("R", -1, 0.5)):
        foot_y, foot_z, pitch = cycle(STEP, phase + offset)
        thigh, shin, foot = leg_turns(body, height, lean, foot_y, foot_z, pitch)
        turns[f"thigh.{side}"] = turn(thigh, -sway, -twist)
        turns[f"shin.{side}"] = turn(shin)
        turns[f"foot.{side}"] = turn(foot)
        # The arm goes back when the leg of the same side goes forward.
        swing = wave(offset - 0.04)
        turns[f"shoulder.{side}"] = turn(0, 0, sign * -3.0 * swing)
        turns[f"upper_arm.{side}"] = turn(6 + 28 * swing, 0, 0) @ turn(0, sign * 27, 0)
        turns[f"forearm.{side}"] = turn(-60 + 16 * swing) @ turn(0, sign * 24, 0)
        turns[f"hand.{side}"] = turn(-6, 0, 0)
    pose(rig, turns, (0, 0, height))


def idle_pose(rig, body, phase):
    breath = np.sin(2 * np.pi * phase)
    late = np.sin(2 * np.pi * (phase - 0.12))
    height = -0.004 + 0.0025 * breath
    turns = {
        "hips": turn(0, 0.6 * late, 0),
        "spine": turn(0.8 - 0.8 * breath, -0.6 * late, 0),
        "chest": turn(0.6 - 1.8 * breath, 0, 0),
        "neck": turn(-0.4 + 0.8 * breath, 0, 0),
        "head": turn(-0.4 + 1.4 * late, 0, 2.2 * np.sin(2 * np.pi * phase + 0.8)),
    }
    for side, sign in (("L", 1), ("R", -1)):
        thigh, shin, foot = leg_turns(body, height, 0, body.ankle[1], body.ankle[2], 0)
        turns[f"thigh.{side}"] = turn(thigh, -0.6 * late, 0)
        turns[f"shin.{side}"] = turn(shin)
        turns[f"foot.{side}"] = turn(foot)
        turns[f"shoulder.{side}"] = turn(0, sign * -2.4 * breath, 0)
        turns[f"upper_arm.{side}"] = turn(3 + 1.0 * late, 0, 0) @ turn(0, sign * (31 + 1.4 * breath), 0)
        turns[f"forearm.{side}"] = turn(-13 - 1.6 * late, sign * 12, 0)
        turns[f"hand.{side}"] = turn(-3, sign * 4, 0)
    pose(rig, turns, (0, 0, height))


def bake_action(rig, body, name, frames, pose_at):
    rig.animation_data_create()
    action = bpy.data.actions.new(name)
    rig.animation_data.action = action
    for frame in range(frames + 1):
        pose_at(rig, body, frame / frames)
        for bone in rig.pose.bones:
            bone.keyframe_insert("rotation_quaternion", frame=frame)
        rig.pose.bones["hips"].keyframe_insert("location", frame=frame)
    action.use_fake_user = True
    return action


def animate(rig, body):
    return {"idle": bake_action(rig, body, "idle", IDLE_FRAMES, idle_pose),
            "walk": bake_action(rig, body, "walk", WALK_FRAMES, walk_pose)}
