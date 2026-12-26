package com.erkek.app.ui.quests

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowRight
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.erkek.app.resources.Res
import com.erkek.app.resources.bmi_formula
import com.erkek.app.resources.bmi_normal
import com.erkek.app.resources.bmi_normal_text
import com.erkek.app.resources.bmi_note
import com.erkek.app.resources.bmi_over
import com.erkek.app.resources.bmi_over_text
import com.erkek.app.resources.bmi_step_divide
import com.erkek.app.resources.bmi_step_measure
import com.erkek.app.resources.bmi_step_square
import com.erkek.app.resources.bmi_title
import com.erkek.app.resources.bmi_under
import com.erkek.app.resources.bmi_under_text
import com.erkek.app.resources.pushup_close
import org.jetbrains.compose.resources.stringResource

/** Blue in every theme, dark enough for white text. */
private val Blue = Color(0xFF1D4ED8)

/** The blue card attached to a quest: a tap opens how to calculate the body mass index and what it means. */
@Composable
internal fun BmiCard(modifier: Modifier = Modifier) {
    var open by rememberSaveable { mutableStateOf(false) }
    Row(
        modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(16.dp))
            .background(Blue)
            .clickable(role = Role.Button) { open = true }
            .padding(14.dp),
        horizontalArrangement = Arrangement.spacedBy(12.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(
            stringResource(Res.string.bmi_title),
            color = Color.White,
            style = MaterialTheme.typography.bodyLarge,
            fontWeight = FontWeight.Bold,
            modifier = Modifier.weight(1f),
        )
        Icon(Icons.AutoMirrored.Filled.KeyboardArrowRight, null, tint = Color.White)
    }
    if (open) BmiDialog { open = false }
}

@Composable
private fun BmiDialog(onClose: () -> Unit) {
    AlertDialog(
        onDismissRequest = onClose,
        containerColor = Blue,
        titleContentColor = Color.White,
        textContentColor = Color.White,
        confirmButton = {
            TextButton(onClick = onClose) { Text(stringResource(Res.string.pushup_close), color = Color.White, fontWeight = FontWeight.Bold) }
        },
        title = { Text(stringResource(Res.string.bmi_title)) },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(
                    stringResource(Res.string.bmi_formula),
                    fontWeight = FontWeight.Bold,
                    textAlign = TextAlign.Center,
                    modifier = Modifier
                        .fillMaxWidth()
                        .background(Color.White.copy(alpha = 0.15f), RoundedCornerShape(12.dp))
                        .padding(12.dp),
                )
                listOf(Res.string.bmi_step_measure, Res.string.bmi_step_square, Res.string.bmi_step_divide).forEachIndexed { i, step ->
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text("${i + 1}.")
                        Text(stringResource(step))
                    }
                }
                HorizontalDivider(color = Color.White.copy(alpha = 0.3f))
                listOf(
                    Res.string.bmi_under to Res.string.bmi_under_text,
                    Res.string.bmi_normal to Res.string.bmi_normal_text,
                    Res.string.bmi_over to Res.string.bmi_over_text,
                ).forEach { (range, meaning) ->
                    Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                        Text(stringResource(range), fontWeight = FontWeight.Bold, modifier = Modifier.weight(2f))
                        Text(stringResource(meaning), modifier = Modifier.weight(3f))
                    }
                }
                HorizontalDivider(color = Color.White.copy(alpha = 0.3f))
                Text(stringResource(Res.string.bmi_note), style = MaterialTheme.typography.bodySmall)
            }
        },
    )
}
