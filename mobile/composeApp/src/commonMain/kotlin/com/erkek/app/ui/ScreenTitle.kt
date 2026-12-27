package com.erkek.app.ui

import androidx.compose.foundation.layout.Column
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

/** The colour of the title of every section, the same as --tone-… on the web. */
enum class Tone(private val light: Color, private val dark: Color) {
    Nutrition(Color(0xFF15803D), Color(0xFF4ADE80)),
    Body(Color(0xFFC2410C), Color(0xFFFB923C)),
    Business(Color(0xFF0369A1), Color(0xFF38BDF8)),
    Quests(Color(0xFFA16207), Color(0xFFFACC15)),
    Community(Color(0xFF7C3AED), Color(0xFFA78BFA)),
    Relationships(Color(0xFFBE123C), Color(0xFFFB7185)),
    Notifications(Color(0xFF0F766E), Color(0xFF2DD4BF)),
    Settings(Color(0xFF475569), Color(0xFF94A3B8)),
    Profile(Color(0xFF4338CA), Color(0xFF818CF8)),
    Stories(Color(0xFFA21CAF), Color(0xFFE879F9));

    val color: Color
        @Composable get() = if (MaterialTheme.colorScheme.background.luminance() < 0.5f) dark else light
}

/** Room for a [ScreenTitle] in a top bar, more with the large text of the phone's settings. */
val titleBarHeight: Dp
    @Composable get() = with(LocalDensity.current) { 56.sp.toDp() } + 16.dp

/** The title of a screen in its top bar: large, in the colour of its section. */
@Composable
fun ScreenTitle(text: String, tone: Tone, subtitle: String? = null) {
    Column {
        Text(
            text, color = tone.color, fontSize = 28.sp, lineHeight = 34.sp, fontWeight = FontWeight.ExtraBold, letterSpacing = (-0.5).sp,
            maxLines = 1, overflow = TextOverflow.Ellipsis,
        )
        if (subtitle != null) {
            Text(
                subtitle, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant,
                maxLines = 1, overflow = TextOverflow.Ellipsis,
            )
        }
    }
}
