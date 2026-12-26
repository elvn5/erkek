package com.erkek.app.ui.training

import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.toArgb
import kotlin.math.max
import kotlin.math.pow
import kotlin.math.sqrt

/** Colours of the parts, in the order of COLOR in scripts/exercise-models.mts; the shorts take the accent colour. */
private val Palette = longArrayOf(
    0xE0A478, 0, 0, 0x282E38, 0xF0F2F5, 0x2C201A, 0x8A5F45, 0xF5F5F5, 0x1E1612, 0xC4786A,
).map { Color(0xFF000000 or it) }
private const val SHORTS = 1
private const val BAND = 2

/** Linear light of 0…1 in 4096 steps to a byte of the screen. */
private val Gamma = IntArray(4097) { ((it / 4096f).pow(1 / 2.2f) * 255 + 0.5f).toInt() }
private fun byte(light: Float) = Gamma[(light * 4096).toInt().coerceIn(0, 4096)]

/**
 * The man doing [exercise], from its model [file], whose format scripts/exercise-models.mts describes. The website draws him with
 * WebGL; here the triangles are lit and sorted from far to near in Kotlin and drawn by the canvas.
 */
class ManModel(private val exercise: Exercise, file: ByteArray) {
    private fun u8(b: ByteArray, at: Int) = b[at].toInt() and 0xFF
    private fun u16(b: ByteArray, at: Int) = u8(b, at) or (u8(b, at + 1) shl 8)

    private val count = u16(file, 0)
    private val rest = FloatArray(count * 6)
    private val boneA = IntArray(count)
    private val boneB = IntArray(count)
    private val weight = FloatArray(count)
    private val part = IntArray(count)
    private val muscle = FloatArray(count)
    private val open = FloatArray(count)
    private val corners: IntArray

    init {
        for (i in 0 until count) {
            val at = 8 + i * 16
            for (k in 0..2) {
                rest[i * 6 + k] = u16(file, at + k * 2).toShort() / 100f
                rest[i * 6 + 3 + k] = file[at + 8 + k] / 127f
            }
            boneA[i] = u8(file, at + 6)
            boneB[i] = u8(file, at + 7)
            weight[i] = u8(file, at + 11) / 255f
            part[i] = u8(file, at + 12)
            muscle[i] = u8(file, at + 13) / 255f
            open[i] = 0.25f + 0.75f * u8(file, at + 14) / 255f
        }
        val indices = u16(file, 4) or (u16(file, 6) shl 16)
        corners = IntArray(indices) { u16(file, 8 + count * 16 + it * 2) }
    }

    private val matrices = FloatArray(exercise.bones * 12)
    private val blend = FloatArray(12)
    /** Where every vertex is now, in centimetres. */
    private val place = FloatArray(count * 3)
    private val colors = IntArray(count)

    // For sorting the triangles of a view by their distance.
    private val away = FloatArray(count)
    private val visible = IntArray(corners.size / 3)
    private val shelf = IntArray(corners.size / 3)
    private val shelves = IntArray(SHELVES + 1)

    private val scene = Batch(1)
    private val flat = Batch(1)
    private val tiles = Batch(View.entries.size)

    /** The man at [depth] in the light, for the drawing that follows. */
    fun pose(depth: Float, accent: Color) {
        light(depth, accent)
        listOf(scene, tiles).forEach { it.paint() }
    }

    fun draw(scope: DrawScope, camera: Camera) = scene.draw(scope, listOf(camera), layer = 1)

    /** The small views, all in one call. */
    fun drawTiles(scope: DrawScope, cameras: List<Camera>) = tiles.draw(scope, cameras, layer = 2)

    /** Pressed flat onto the mat, in one opaque [color], so that his parts do not darken it twice. */
    fun drawShadow(scope: DrawScope, camera: Camera, color: Color) = flat.shadow(scope, camera, color.toArgb())

    /** Triangles for one call: the same man from [views] cameras. */
    private inner class Batch(views: Int) {
        private val points = FloatArray(count * 2 * views)
        private val tint = IntArray(count * views)
        private val indices = ShortArray(corners.size * views)
        private var used = 0

        fun paint() {
            for (v in tint.indices step count) colors.copyInto(tint, v)
        }

        fun draw(scope: DrawScope, cameras: List<Camera>, layer: Int) {
            used = 0
            cameras.forEachIndexed { i, camera -> view(i * count, camera) }
            scope.drawTriangles(points, tint, indices, used, layer)
        }

        fun shadow(scope: DrawScope, camera: Camera, argb: Int) {
            used = 0
            tint.fill(argb)
            project(0, camera, back = exercise.shadowBack, up = exercise.shadowUp, tall = 0f)
            for (t in corners.indices step 3) if (facing(0, t)) for (c in 0..2) indices[used++] = corners[t + c].toShort()
            scope.drawTriangles(points, tint, indices, used, layer = 0)
        }

        /** To the screen; for the shadow, heights turn into a shift [back] and away. */
        private fun project(first: Int, camera: Camera, back: Float = 0f, up: Float = 0f, tall: Float = 1f) {
            val (tx, ty, tz) = camera.target
            val (rx, ry, rz) = camera.right
            val (ux, uy, uz) = camera.up
            val (nx, ny, nz) = camera.near
            for (i in 0 until count) {
                val h = place[i * 3 + 1]
                val x = place[i * 3] - back * h - tx
                val y = h * tall - ty
                val z = place[i * 3 + 2] - up * h - tz
                val w = camera.distance - (x * nx + y * ny + z * nz)
                // The skin right under the cloth is about as far; the cloth has to win.
                away[i] = if (part[i] == SHORTS || part[i] == BAND) w - CLOTH else w
                points[(first + i) * 2] = camera.center.x + (x * rx + y * ry + z * rz) * camera.focal / w
                points[(first + i) * 2 + 1] = camera.center.y - (x * ux + y * uy + z * uz) * camera.focal / w
            }
        }

        private fun view(first: Int, camera: Camera) {
            project(first, camera)
            // Counting sort: the farthest shelf first.
            shelves.fill(0)
            val farthest = camera.distance + camera.size / 2
            var n = 0
            for (t in corners.indices step 3) {
                if (!facing(first, t)) continue
                val distance = (away[corners[t]] + away[corners[t + 1]] + away[corners[t + 2]]) / 3
                val s = ((farthest - distance) * (SHELVES / camera.size)).toInt().coerceIn(0, SHELVES - 1)
                visible[n] = t
                shelf[n++] = s
                shelves[s + 1]++
            }
            for (s in 0 until SHELVES) shelves[s + 1] += shelves[s]
            val start = used
            for (k in 0 until n) {
                val t = visible[k]
                val to = start + shelves[shelf[k]]++ * 3
                for (c in 0..2) indices[to + c] = (first + corners[t + c]).toShort()
            }
            used = start + n * 3
        }

        /** Whether the triangle at [t] shows its outer side. */
        private fun facing(first: Int, t: Int): Boolean {
            val a = (first + corners[t]) * 2
            val b = (first + corners[t + 1]) * 2
            val c = (first + corners[t + 2]) * 2
            return (points[b] - points[a]) * (points[c + 1] - points[a + 1]) - (points[b + 1] - points[a + 1]) * (points[c] - points[a]) < 0
        }
    }

    /** Moves the vertices with the bones and lights them. */
    private fun light(depth: Float, accent: Color) {
        exercise.matrices(depth, matrices)
        val effort = if (exercise.hold) 0.6f + 0.25f * depth else 0.25f + 0.6f * depth
        val palette = FloatArray(Palette.size * 3)
        Palette.forEachIndexed { i, color ->
            val c = if (i == SHORTS || i == BAND) accent else color
            val k = if (i == BAND) 0.35f else 1f
            palette[i * 3] = c.red.pow(2.2f) * k
            palette[i * 3 + 1] = c.green.pow(2.2f) * k
            palette[i * 3 + 2] = c.blue.pow(2.2f) * k
        }
        for (i in 0 until count) {
            val w = weight[i]
            val a = boneA[i] * 12
            val b = boneB[i] * 12
            for (k in 0 until 12) blend[k] = matrices[a + k] * (1 - w) + matrices[b + k] * w
            val x = rest[i * 6]
            val y = rest[i * 6 + 1]
            val z = rest[i * 6 + 2]
            val p = rest[i * 6 + 3]
            val q = rest[i * 6 + 4]
            val r = rest[i * 6 + 5]
            place[i * 3] = blend[0] * x + blend[1] * y + blend[2] * z + blend[3]
            place[i * 3 + 1] = blend[4] * x + blend[5] * y + blend[6] * z + blend[7]
            place[i * 3 + 2] = blend[8] * x + blend[9] * y + blend[10] * z + blend[11]
            val nx = blend[0] * p + blend[1] * q + blend[2] * r
            val ny = blend[4] * p + blend[5] * q + blend[6] * r
            val nz = blend[8] * p + blend[9] * q + blend[10] * r
            val n = 1 / max(1e-3f, sqrt(nx * nx + ny * ny + nz * nz))

            // The light comes from above, a little from the viewer and from ahead; the rest is the sky and the floor.
            val sun = max(0f, (nx * 0.419f + ny * 0.758f + nz * 0.499f) * n)
            val light = open[i] * (0.42f + 0.16f * ny * n + 0.85f * sun)
            val m = muscle[i] * effort
            val c = part[i] * 3
            colors[i] = (0xFF shl 24) or
                (byte((palette[c] * (1 - m) + 0.75f * m) * light) shl 16) or
                (byte((palette[c + 1] * (1 - m) + 0.012f * m) * light) shl 8) or
                byte((palette[c + 2] * (1 - m) + 0.025f * m) * light)
        }
    }

    private companion object {
        /** Steps of about a millimetre over the depth of the scene. */
        const val SHELVES = 2600
        const val CLOTH = 2.5f
    }
}

/**
 * Draws triangles with a colour per corner: [points] are x, y pairs, [colors] ARGB, and the first [count] of
 * [indices], taken as unsigned, name the corners. Calls of one frame have different [layer]s, from 0.
 */
expect fun DrawScope.drawTriangles(points: FloatArray, colors: IntArray, indices: ShortArray, count: Int, layer: Int)
