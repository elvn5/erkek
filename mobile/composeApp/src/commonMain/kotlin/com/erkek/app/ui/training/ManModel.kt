package com.erkek.app.ui.training

import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.DrawScope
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
 * WebGL; here the triangles are lit and sorted from far to near in Kotlin and drawn by the canvas in one call.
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
    // The vertices of the three views, then those of the shadow.
    private val points = FloatArray(count * 4 * 2)
    private val colors = IntArray(count * 4)
    private val indices = ShortArray(corners.size * 4)
    private var used = 0

    // For sorting the triangles of a view by their distance.
    private val visible = IntArray(corners.size / 3)
    private val shelf = IntArray(corners.size / 3)
    private val shelves = IntArray(SHELVES + 1)

    fun draw(scope: DrawScope, at: Arrangement, depth: Float, accent: Color, shadow: Color) {
        pose(depth, accent)
        used = 0
        shadow(at, shadow)
        Projection.entries.forEach { view(it, at) }
        scope.drawTriangles(points, colors, indices, used)
    }

    /** Moves the vertices with the bones and lights them. */
    private fun pose(depth: Float, accent: Color) {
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
            val color = (0xFF shl 24) or
                (byte((palette[c] * (1 - m) + 0.75f * m) * light) shl 16) or
                (byte((palette[c + 1] * (1 - m) + 0.012f * m) * light) shl 8) or
                byte((palette[c + 2] * (1 - m) + 0.025f * m) * light)
            colors[i] = color
            colors[count + i] = color
            colors[2 * count + i] = color
        }
    }

    /** The shadow on the mat, which only the view from above can show. */
    private fun shadow(at: Arrangement, color: Color) {
        val corner = at.corners.getValue(Projection.Top)
        val box = exercise.boxes.getValue(Projection.Top)
        val argb = (0xFF shl 24) or ((color.red * 255).toInt() shl 16) or ((color.green * 255).toInt() shl 8) or (color.blue * 255).toInt()
        val first = 3 * count
        for (i in 0 until count) {
            val height = place[i * 3 + 1]
            points[(first + i) * 2] = corner.x + (place[i * 3] - exercise.shadowBack * height - box.left) * at.scale
            points[(first + i) * 2 + 1] = corner.y + (box.top + place[i * 3 + 2] - exercise.shadowUp * height) * at.scale
            colors[first + i] = argb
        }
        for (t in corners.indices step 3) if (facing(first, t)) add(first, t)
    }

    private fun view(projection: Projection, at: Arrangement) {
        val corner = at.corners.getValue(projection)
        val box = exercise.boxes.getValue(projection)
        val first = projection.ordinal * count
        // Which coordinate goes to the right, which goes up and which comes towards the viewer.
        val right = if (projection == Projection.Front) 2 else 0
        val rightSign = if (projection == Projection.Front) -1f else 1f
        val up = if (projection == Projection.Top) 2 else 1
        val upSign = if (projection == Projection.Top) -1f else 1f
        val near = when (projection) { Projection.Side -> 2; Projection.Front -> 0; Projection.Top -> 1 }
        for (i in 0 until count) {
            points[(first + i) * 2] = corner.x + (place[i * 3 + right] * rightSign - box.left) * at.scale
            points[(first + i) * 2 + 1] = corner.y + (box.top - place[i * 3 + up] * upSign) * at.scale
        }

        // Counting sort: the farthest shelf first.
        shelves.fill(0)
        var n = 0
        for (t in corners.indices step 3) {
            if (!facing(first, t)) continue
            val distance = place[corners[t] * 3 + near] + place[corners[t + 1] * 3 + near] + place[corners[t + 2] * 3 + near]
            val s = ((distance / 3 + 70) * (SHELVES / 260f)).toInt().coerceIn(0, SHELVES - 1)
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

    private fun add(first: Int, t: Int) {
        for (c in 0..2) indices[used++] = (first + corners[t + c]).toShort()
    }

    private companion object {
        /** Steps of about a millimetre over the depth of the scene. */
        const val SHELVES = 2600
    }
}

/**
 * Draws triangles with a colour per corner: [points] are x, y pairs, [colors] ARGB, and the first [count] of
 * [indices], taken as unsigned, name the corners.
 */
expect fun DrawScope.drawTriangles(points: FloatArray, colors: IntArray, indices: ShortArray, count: Int)
