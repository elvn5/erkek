package com.erkek.app.ui.social

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.erkek.app.data.QuestPath
import com.erkek.app.resources.Res
import com.erkek.app.resources.member_level
import com.erkek.app.resources.member_xp
import com.erkek.app.ui.Tone
import com.erkek.app.ui.quests.QuestGold
import org.jetbrains.compose.resources.stringResource

/** The user's own level with the experience towards the next one. */
@Composable
fun MemberLevel(path: QuestPath, modifier: Modifier = Modifier) {
    Column(modifier) {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
            Text(stringResource(Res.string.member_level, path.level), color = Tone.Quests.color, fontWeight = FontWeight.Bold)
            Text(
                stringResource(Res.string.member_xp, path.xp, path.level * path.xpPerLevel),
                style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant,
                modifier = Modifier.padding(start = 12.dp),
            )
        }
        LinearProgressIndicator(
            progress = { (path.xp % path.xpPerLevel).toFloat() / path.xpPerLevel },
            modifier = Modifier.padding(top = 4.dp).fillMaxWidth().height(6.dp),
            color = QuestGold,
            trackColor = MaterialTheme.colorScheme.outline,
            strokeCap = StrokeCap.Round,
            gapSize = 0.dp,
            drawStopIndicator = {},
        )
    }
}
