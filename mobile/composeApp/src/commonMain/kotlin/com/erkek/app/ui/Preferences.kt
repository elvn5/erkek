package com.erkek.app.ui

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.border
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.erkek.app.data.AppPreferences
import com.erkek.app.data.Language
import com.erkek.app.resources.Res
import com.erkek.app.resources.settings_dark_theme
import com.erkek.app.ui.social.SocialIcons
import org.jetbrains.compose.resources.stringResource
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.sin

/**
 * The language on screen. Every string is read from the platform's current language, which Compose does not
 * observe; being static, this local recomposes the whole UI when it changes and keeps its state.
 */
val LocalLanguage = staticCompositionLocalOf { Language.English }

/** The chosen theme, or the system's while none is chosen. */
@Composable
fun AppPreferences.isDark(): Boolean {
    val chosen by darkTheme.collectAsStateWithLifecycle()
    return chosen ?: isSystemInDarkTheme()
}

/** The light / dark switch and the language flags. */
@Composable
fun PreferencesRow(preferences: AppPreferences, modifier: Modifier = Modifier) {
    val dark = preferences.isDark()
    val language by preferences.language.collectAsStateWithLifecycle()
    val themeLabel = stringResource(Res.string.settings_dark_theme)
    Row(modifier, horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
        Switch(
            checked = dark,
            onCheckedChange = preferences::setDarkTheme,
            thumbContent = {
                Icon(if (dark) SocialIcons.Moon else SocialIcons.Sun, null, Modifier.size(SwitchDefaults.IconSize))
            },
            colors = SwitchDefaults.colors(
                checkedIconColor = MaterialTheme.colorScheme.primary,
                uncheckedThumbColor = MaterialTheme.colorScheme.onSurfaceVariant,
                uncheckedIconColor = MaterialTheme.colorScheme.surface,
                uncheckedTrackColor = MaterialTheme.colorScheme.surfaceContainer,
            ),
            modifier = Modifier.semantics { contentDescription = themeLabel },
        )
        Row(Modifier.selectableGroup()) {
            Language.entries.forEach { l ->
                FlagButton(l, selected = l == language) { preferences.setLanguage(l) }
            }
        }
    }
}

@Composable
private fun FlagButton(language: Language, selected: Boolean, onClick: () -> Unit) {
    val ring = if (selected) MaterialTheme.colorScheme.primary else Color.Transparent
    Box(
        Modifier
            .size(width = 44.dp, height = 48.dp)
            .selectable(selected, role = Role.RadioButton, onClick = onClick)
            .semantics { contentDescription = language.label },
        contentAlignment = Alignment.Center,
    ) {
        Canvas(
            Modifier
                .border(2.dp, ring, RoundedCornerShape(7.dp))
                .padding(4.dp)
                .size(width = 30.dp, height = 20.dp)
                .clip(RoundedCornerShape(3.dp))
                .alpha(if (selected) 1f else 0.6f),
        ) { drawFlag(language) }
    }
}

/** Flag of the language's country. Drawn rather than an emoji: some Android fonts have no flags. */
private fun DrawScope.drawFlag(language: Language) {
    val w = size.width
    val h = size.height
    val c = center
    when (language) {
        Language.Russian -> listOf(Color.White, Color(0xFF0039A6), Color(0xFFD52B1E)).forEachIndexed { i, color ->
            drawRect(color, Offset(0f, h * i / 3), Size(w, h - h * i / 3))
        }
        Language.English -> {
            drawRect(Color(0xFF012169))
            val red = Color(0xFFC8102E)
            fun diagonals(color: Color, width: Float) {
                drawLine(color, Offset.Zero, Offset(w, h), h * width)
                drawLine(color, Offset(w, 0f), Offset(0f, h), h * width)
            }
            fun cross(color: Color, width: Float) {
                drawLine(color, Offset(c.x, 0f), Offset(c.x, h), h * width)
                drawLine(color, Offset(0f, c.y), Offset(w, c.y), h * width)
            }
            diagonals(Color.White, 0.2f)
            diagonals(red, 0.075f)
            cross(Color.White, 0.33f)
            cross(red, 0.2f)
        }
        Language.Turkish -> {
            val red = Color(0xFFE30A17)
            drawRect(red)
            drawCircle(Color.White, h * 0.25f, Offset(h * 0.5f, c.y))
            drawCircle(red, h * 0.2f, Offset(h * 0.5625f, c.y))
            drawPath(star(Offset(h * 0.79f, c.y), h * 0.125f), Color.White)
        }
        Language.Kyrgyz -> {
            val red = Color(0xFFE8112D)
            val yellow = Color(0xFFFFEF00)
            drawRect(red)
            // The sun: a ring of 40 rays around the disc with the tunduk.
            val rays = h * 0.255f
            val step = (2 * PI * rays / 40).toFloat()
            drawCircle(yellow, rays, style = Stroke(h * 0.09f, pathEffect = PathEffect.dashPathEffect(floatArrayOf(step * 0.62f, step * 0.38f))))
            drawCircle(yellow, h * 0.19f)
            val line = Stroke(h * 0.022f)
            val r = h * 0.125f
            drawCircle(red, r, style = line)
            for (side in listOf(-1f, 1f)) {
                drawLine(red, Offset(c.x - r, c.y + side * r * 0.25f), Offset(c.x + r, c.y - side * r * 0.25f), line.width)
                drawLine(red, Offset(c.x + side * r * 0.25f, c.y - r), Offset(c.x - side * r * 0.25f, c.y + r), line.width)
            }
        }
    }
}

/** A five-pointed star with one point to the left, as on the Turkish flag. */
private fun star(center: Offset, radius: Float) = Path().apply {
    for (i in 0 until 10) {
        val r = if (i % 2 == 0) radius else radius * 0.382f
        val a = PI + i * PI / 5
        val x = center.x + r * cos(a).toFloat()
        val y = center.y + r * sin(a).toFloat()
        if (i == 0) moveTo(x, y) else lineTo(x, y)
    }
    close()
}
