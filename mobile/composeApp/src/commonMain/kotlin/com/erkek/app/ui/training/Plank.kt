package com.erkek.app.ui.training

import kotlin.math.cos
import kotlin.math.sin
import kotlin.math.sqrt

// The plank on the forearms: x goes from the toes towards the head. A port of plank.ts of the website.

/** The elbow and the wrist on the side of the viewer; the other side mirrors them. */
private val Elbow = Vec(138.5f, 4.8f, 18.5f)
private val Wrist = Vec(167.2f, 3.4f, 14.6f)
private const val UPPER_ARM = 30f
/** Ankle to shoulder, and how steep this straight line is: from the ankles at 14 cm to the shoulders above the elbows. */
private const val BODY = 140f
private const val SIN = 20.8f / BODY
private val Cos = sqrt(1 - SIN * SIN)
/** Nobody is a statue: with every breath he rocks over his elbows by this angle to each side. */
private const val SWAY = 0.035f

/** The floor, the body, then the upper arm and the forearm of each side; the depth is that of the breath. */
private fun plankFrames(depth: Float): List<Frame> {
    val sway = SWAY * (2 * depth - 1)
    val shoulder = Elbow + Vec(sin(sway), cos(sway), 0f) * UPPER_ARM
    val x = Vec(Cos, SIN, 0f)
    val body = Frame(shoulder.copy(z = 0f) - x * BODY, x, Vec(-SIN, Cos, 0f), Vec(0f, 0f, 1f))
    /** [outside] is where the outer side of the elbow looks. */
    fun bone(from: Vec, to: Vec, outside: Vec): Frame {
        val along = (to - from).unit()
        val z = (along cross outside).unit()
        return Frame(from, along, z cross along, z)
    }
    val near = listOf(bone(shoulder, Elbow, Vec(-1f, 0f, 0f)), bone(Elbow, Wrist, Vec(0f, -1f, 0f)))
    return listOf(Floor, body) + near + near.map { it.mirrored() }
}

val Plank = Exercise(
    model = "plank-man.bin",
    restDepth = 0.5f,
    hold = true,
    boxes = mapOf(
        Projection.Side to ViewBox(left = -20f, top = 80f, width = 218f, height = 86f),
        Projection.Front to ViewBox(left = -46f, top = 80f, width = 92f, height = 86f),
        Projection.Top to ViewBox(left = -20f, top = 52f, width = 218f, height = 100f),
    ),
    mat = Mat(back = -14f, front = 192f, side = 38f),
    line = StraightLine(from = 2f, to = 146f, behind = 19f),
    shadowBack = 0.12f, shadowUp = 0.2f,
    frames = ::plankFrames,
)
