package com.erkek.app.ui.training

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.withFrameNanos
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.clipPath
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.erkek.app.resources.Res
import com.erkek.app.resources.body_title
import com.erkek.app.resources.cd_pushup
import com.erkek.app.resources.pushup_down
import com.erkek.app.resources.pushup_how
import com.erkek.app.resources.pushup_muscles
import com.erkek.app.resources.pushup_step_down
import com.erkek.app.resources.pushup_step_hands
import com.erkek.app.resources.pushup_step_line
import com.erkek.app.resources.pushup_step_up
import com.erkek.app.resources.pushup_title
import com.erkek.app.resources.pushup_up
import com.erkek.app.ui.social.BackButton
import org.jetbrains.compose.resources.stringResource
import kotlin.math.PI
import kotlin.math.acos
import kotlin.math.atan2

private val Skin = Color(0xFFD9986A)
private val SkinFar = Color(0xFFA86F49)
private val Hair = Color(0xFF3A2A20)
private val ShortsFar = Color(0xFF0F5F94)
private val Work = Color(0xFFF4212E)

/** "Body training", opened from the level page: shows how the push-up is done. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun BodyTrainingScreen() {
    val muted = MaterialTheme.colorScheme.onSurfaceVariant
    Scaffold(
        topBar = {
            TopAppBar(
                navigationIcon = { BackButton() },
                title = {
                    Column {
                        Text(stringResource(Res.string.pushup_title), fontWeight = FontWeight.Bold)
                        Text(stringResource(Res.string.body_title), style = MaterialTheme.typography.bodySmall, color = muted)
                    }
                },
            )
        },
        contentWindowInsets = WindowInsets(0),
    ) { padding ->
        Column(
            Modifier.fillMaxSize().padding(padding).verticalScroll(rememberScrollState()),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            Column(Modifier.widthIn(max = 720.dp)) {
                PushUpCanvas()
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    // The dot has the colour of the working muscles on the canvas.
                    Row(horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically) {
                        Box(Modifier.size(12.dp).background(Work, CircleShape))
                        Text(stringResource(Res.string.pushup_muscles), color = muted)
                    }
                    Text(
                        stringResource(Res.string.pushup_how),
                        style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.ExtraBold,
                        modifier = Modifier.padding(top = 12.dp),
                    )
                    listOf(
                        Res.string.pushup_step_hands, Res.string.pushup_step_line, Res.string.pushup_step_down, Res.string.pushup_step_up,
                    ).forEachIndexed { i, step ->
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            Text("${i + 1}.", color = muted)
                            Text(stringResource(step))
                        }
                    }
                }
            }
        }
    }
}

/** A man doing push-ups, seen from the side. The working muscles redden as he goes down. */
@Composable
private fun PushUpCanvas() {
    val time by produceState(0f) {
        val start = withFrameNanos { it }
        while (true) withFrameNanos { value = (it - start) / 1_000_000_000f }
    }
    val goingDown by remember { derivedStateOf { pushUpAt(time).goingDown } }
    val scheme = MaterialTheme.colorScheme
    val description = stringResource(Res.string.cd_pushup)
    Box(Modifier.fillMaxWidth().background(scheme.surfaceContainerLow)) {
        Canvas(Modifier.fillMaxWidth().aspectRatio(SPAN / (ABOVE + BELOW)).semantics { contentDescription = description }) {
            with(Figure(this)) {
                draw(pushUpAt(time).depth, text = scheme.onSurface, muted = scheme.onSurfaceVariant, floor = scheme.outline, accent = scheme.primary)
            }
        }
        Text(
            if (goingDown) "↓ " + stringResource(Res.string.pushup_down) else "↑ " + stringResource(Res.string.pushup_up),
            style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.ExtraBold,
            modifier = Modifier.align(Alignment.TopCenter).padding(top = 8.dp),
        )
    }
}

/** What the canvas shows, in centimetres: from behind the feet to past the head, and the height above the floor. */
private const val LEFT = -22f
private const val SPAN = 212f
private const val ABOVE = 104f
private const val BELOW = 16f

/** Draws in the centimetres of [PushUpPose]. */
private class Figure(private val scope: DrawScope) {
    private val scale = scope.size.width / SPAN

    fun draw(depth: Float, text: Color, muted: Color, floor: Color, accent: Color) {
        val (ankle, knee, hip, shoulder, elbow, wrist, head) = pushUpPose(depth)
        val thigh = mix(knee, hip, 0.35f)
        val waist = mix(hip, shoulder, 0.16f)
        val chest = mix(hip, shoulder, 0.85f)

        // The floor and the shadow, darker as the body comes closer.
        line(Offset(LEFT, 0f), Offset(LEFT + SPAN, 0f), 1f, floor)
        ellipse(Offset(82f, -5f), 88f, 4f, muted.copy(alpha = 0.12f + 0.16f * depth))

        // The straight line the body keeps.
        val up = Offset(0f, 21f)
        line(ankle + up, head + up, 0.8f, accent, PathEffect.dashPathEffect(floatArrayOf(5 * scale, 4 * scale)))

        // The far side of the body, a little ahead and darker.
        val far = Offset(5f, 1.5f)
        taper(shoulder + far, 5.5f, elbow + far, 4.2f, SkinFar)
        taper(elbow + far, 4.2f, wrist + far, 3f, SkinFar)
        line(wrist + far, wrist + Offset(14f, -1f), 5f, SkinFar)
        taper(ankle + far, 3.6f, knee + far, 5.5f, SkinFar)
        taper(thigh + far, 7.5f, hip + far, 9f, ShortsFar)

        // Legs, shoes, trunk, neck, shorts.
        taper(ankle, 4f, knee, 6f, Skin)
        taper(knee, 6f, hip, 8.5f, Skin)
        taper(ankle + Offset(-3f, 1f), 4.2f, ankle + Offset(3f, -7f), 3f, text)
        taper(shoulder, 8.5f, head, 4.5f, Skin)
        taper(hip, 8.5f, chest, 12f, Skin)
        // The working chest and core redden, within the outline of the trunk.
        val effort = 0.25f + 0.6f * depth
        scope.clipPath(taperPath(hip, 8.5f, chest, 12f)) {
            glow(chest + Offset(0f, -7f), 17f, effort)
            glow(mix(hip, shoulder, 0.42f) + Offset(0f, -7f), 14f, effort * 0.6f)
        }
        taper(thigh, 8f, hip, 9.5f, accent)
        taper(hip, 9.5f, waist, 9.8f, accent)

        // The head looks at the floor: hair on the back of it, the nose below.
        ellipse(head + Offset(4f, -10f), 2.4f, 2.4f, Skin)
        ellipse(head + Offset(1.5f, 1.8f), 10.8f, 10.8f, Hair)
        ellipse(head + Offset(0.5f, -1.8f), 9.4f, 9.4f, Skin)
        ellipse(head + Offset(-1f, 0f), 1.8f, 2.4f, SkinFar)

        // The near arm on top, with its triceps and shoulder.
        taper(shoulder, 7f, elbow, 5f, Skin)
        taper(elbow, 5f, wrist, 3.4f, Skin)
        line(wrist, wrist + Offset(10f, -1.2f), 5.4f, Skin)
        taper(mix(shoulder, elbow, 0.25f), 3.4f, mix(shoulder, elbow, 0.85f), 2.4f, Work.copy(alpha = effort))
        glow(shoulder, 7f, effort)
    }

    private fun mix(a: Offset, b: Offset, k: Float) = a + (b - a) * k

    private fun px(p: Offset) = Offset((p.x - LEFT) * scale, (ABOVE - p.y) * scale)

    private fun line(a: Offset, b: Offset, width: Float, color: Color, effect: PathEffect? = null) =
        scope.drawLine(color, px(a), px(b), width * scale, StrokeCap.Round, effect)

    private fun ellipse(center: Offset, rx: Float, ry: Float, color: Color) =
        scope.drawOval(color, px(center) - Offset(rx, ry) * scale, Size(rx, ry) * (2 * scale))

    /** A limb that grows from radius [ra] at [a] to [rb] at [b]. */
    private fun taper(a: Offset, ra: Float, b: Offset, rb: Float, color: Color) = scope.drawPath(taperPath(a, ra, b, rb), color)

    /** Its outline: round ends joined by their common tangents. */
    private fun taperPath(a: Offset, ra: Float, b: Offset, rb: Float): Path {
        // The canvas has y down, hence the mirrored angle.
        val angle = degrees(atan2(a.y - b.y, b.x - a.x))
        val side = degrees(acos((ra - rb) / (b - a).getDistance()))
        return Path().apply {
            arcTo(Rect(px(a), ra * scale), angle + side, 360 - 2 * side, forceMoveTo = true)
            arcTo(Rect(px(b), rb * scale), angle - side, 2 * side, forceMoveTo = false)
            close()
        }
    }

    private fun degrees(radians: Float) = radians * 180 / PI.toFloat()

    private fun glow(center: Offset, radius: Float, alpha: Float) = scope.drawCircle(
        Brush.radialGradient(listOf(Work.copy(alpha = alpha), Work.copy(alpha = 0f)), px(center), radius * scale),
        radius * scale,
        px(center),
    )
}
