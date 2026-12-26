package com.erkek.app.ui.training

import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.hypot
import kotlin.math.sin
import kotlin.math.sqrt

// Raising the hips in a side plank: he lies on his left side with the chest to the viewer, x goes from the feet towards
// the head. A port of side-plank-raise.ts of the website.

/** The middle of the feet, one on the other. */
private val Feet = Vec(0f, 9f, 0f)
/** Along the body from the feet to the hips and the shoulders. */
private const val HIPS = 90f
private const val SHOULDERS = 140f
private const val SHOULDER_WIDTH = 18.5f
private const val UPPER_ARM = 30f
/** How steep the straight body is at the top, and how high the hips are at the bottom. */
private const val SLOPE = 0.31f
private const val HIPS_BOTTOM = 19f
/** The forearm lies ahead of him on the floor. */
private val ForearmAlong = Vec(0.12f, -0.05f, 1f).unit()

/** A part of the body at a place, [x] along it: his back looks away from the viewer, z to his right, which is up. */
private fun lying(o: Vec, x: Vec) = Frame(o, x, Vec(0f, 0f, -1f), Vec(-x.y, x.x, 0f))

/** A bone of an arm; [outside] is where the outer side of the elbow looks. */
private fun bone(o: Vec, along: Vec, outside: Vec): Frame {
    val z = (along cross outside).unit()
    return Frame(o, along, z cross along, z)
}

private val Straight = lying(Feet, Vec(sqrt(1 - SLOPE * SLOPE), SLOPE, 0f))
private val HipsTop = Feet + Straight.x * HIPS
/** At the top the elbow is right under the shoulder. */
private val Elbow = Feet + Straight.x * SHOULDERS - Straight.z * SHOULDER_WIDTH - Vec(0f, UPPER_ARM, 0f)

/** The floor, the body, the legs, then the upper arm and the forearm of the free arm and of the one he stands on. */
private fun sidePlankRaiseFrames(depth: Float): List<Frame> {
    val rise = (HipsTop.y + (HIPS_BOTTOM - HipsTop.y) * depth - Feet.y) / HIPS
    val legs = lying(Feet, Vec(sqrt(1 - rise * rise), rise, 0f))
    val hips = Feet + legs.x * HIPS

    // The lower shoulder is as far from the hips as the body has it, and an upper arm away from the elbow.
    val along = SHOULDERS - HIPS
    val shoulder = bend(hips, Elbow, hypot(along, SHOULDER_WIDTH), UPPER_ARM, Vec(0f, 1f, 0f)).joint
    val toShoulder = shoulder - hips
    val angle = atan2(toShoulder.y, toShoulder.x) + atan2(SHOULDER_WIDTH, along)
    val trunk = lying(hips, Vec(cos(angle), sin(angle), 0f))
    val body = trunk.copy(o = hips - trunk.x * HIPS)

    val away = Vec(0f, 0f, -1f)
    val upper = bone(shoulder, (Elbow - shoulder).unit(), away)
    val fore = bone(Elbow, ForearmAlong, Vec(0f, -1f, 0f))
    // The free arm points up.
    val free = body.o + body.x * SHOULDERS + body.z * SHOULDER_WIDTH
    val freeUpper = bone(free, Vec(0.04f, 1f, 0.06f).unit(), away)
    val freeFore = bone(free + freeUpper.x * UPPER_ARM, Vec(0.02f, 1f, 0.12f).unit(), away)
    return listOf(Floor, body, legs, freeUpper, freeFore, upper, fore)
}

val SidePlankRaise = Exercise(
    model = "side-plank-raise-man.bin",
    restDepth = 0.5f,
    height = 152f,
    mat = Mat(back = -18f, front = 176f, side = 52f),
    line = null,
    shadowBack = 0.06f, shadowUp = 0.12f,
    frames = ::sidePlankRaiseFrames,
)
