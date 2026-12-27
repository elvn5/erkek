package com.erkek.app.ui.quests

import com.erkek.app.resources.relationships_title
import com.erkek.app.resources.relationships_subtitle
import com.erkek.app.resources.relationships_note
import com.erkek.app.resources.relationships_meet
import com.erkek.app.resources.relationships_meet_1
import com.erkek.app.resources.relationships_meet_2
import com.erkek.app.resources.relationships_meet_3
import com.erkek.app.resources.relationships_date
import com.erkek.app.resources.relationships_date_1
import com.erkek.app.resources.relationships_date_2
import com.erkek.app.resources.relationships_date_3
import com.erkek.app.resources.relationships_build
import com.erkek.app.resources.relationships_build_1
import com.erkek.app.resources.relationships_build_2
import com.erkek.app.resources.relationships_build_3
import androidx.compose.material3.TextButton
import com.erkek.app.resources.action_retry
import com.erkek.app.resources.relationships_locked
import com.erkek.app.resources.relationships_locked_text
import com.erkek.app.ui.CenteredMessage
import com.erkek.app.ui.text
import com.erkek.app.ui.social.Locked
import com.erkek.app.ui.ScreenTitle
import com.erkek.app.ui.Tone
import com.erkek.app.ui.titleBarHeight
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.LifecycleStartEffect
import com.erkek.app.data.CurrentQuest
import com.erkek.app.resources.Res
import com.erkek.app.resources.level_go_to_quest
import com.erkek.app.resources.nutrition_eat
import com.erkek.app.resources.nutrition_eat_1
import com.erkek.app.resources.nutrition_eat_2
import com.erkek.app.resources.nutrition_eat_3
import com.erkek.app.resources.nutrition_note
import com.erkek.app.resources.nutrition_product_1
import com.erkek.app.resources.nutrition_product_10
import com.erkek.app.resources.nutrition_product_11
import com.erkek.app.resources.nutrition_product_12
import com.erkek.app.resources.nutrition_product_13
import com.erkek.app.resources.nutrition_product_14
import com.erkek.app.resources.nutrition_product_2
import com.erkek.app.resources.nutrition_product_3
import com.erkek.app.resources.nutrition_product_4
import com.erkek.app.resources.nutrition_product_5
import com.erkek.app.resources.nutrition_product_6
import com.erkek.app.resources.nutrition_product_7
import com.erkek.app.resources.nutrition_product_8
import com.erkek.app.resources.nutrition_product_9
import com.erkek.app.resources.nutrition_subtitle
import com.erkek.app.resources.nutrition_title
import com.erkek.app.resources.quest_kicker
import com.erkek.app.ui.social.BackButton
import com.erkek.app.ui.social.LocalNavigator
import org.jetbrains.compose.resources.StringResource
import org.jetbrains.compose.resources.stringResource

/** The sections to read for a quest. [bmi] shows how to calculate the body mass index first and asks for it last. */
enum class Guide(
    val title: StringResource,
    val subtitle: StringResource,
    val tone: Tone,
    val bmi: Boolean,
    val note: StringResource,
    val parts: List<Part>,
    /** To tick off through the day, after the parts. */
    val products: List<StringResource> = emptyList(),
) {
    Nutrition(
        Res.string.nutrition_title, Res.string.nutrition_subtitle, Tone.Nutrition, bmi = true, note = Res.string.nutrition_note,
        parts = listOf(
            Part(
                Res.string.nutrition_eat,
                Res.string.nutrition_eat_1,
                Res.string.nutrition_eat_2,
                Res.string.nutrition_eat_3,
            ),
        ),
        products = listOf(
            Res.string.nutrition_product_1, Res.string.nutrition_product_2, Res.string.nutrition_product_3, Res.string.nutrition_product_4,
            Res.string.nutrition_product_5, Res.string.nutrition_product_6, Res.string.nutrition_product_7, Res.string.nutrition_product_8,
            Res.string.nutrition_product_9, Res.string.nutrition_product_10, Res.string.nutrition_product_11, Res.string.nutrition_product_12,
            Res.string.nutrition_product_13, Res.string.nutrition_product_14,
        ),
    ),
    Relationships(
        Res.string.relationships_title, Res.string.relationships_subtitle, Tone.Relationships, bmi = false, note = Res.string.relationships_note,
        parts = listOf(
            Part(Res.string.relationships_meet, Res.string.relationships_meet_1, Res.string.relationships_meet_2, Res.string.relationships_meet_3),
            Part(Res.string.relationships_date, Res.string.relationships_date_1, Res.string.relationships_date_2, Res.string.relationships_date_3),
            Part(Res.string.relationships_build, Res.string.relationships_build_1, Res.string.relationships_build_2, Res.string.relationships_build_3),
        ),
    );

    class Part(val title: StringResource, vararg val items: StringResource)

    companion object {
        /** The section of a quest by the name the API gives it; null when this version does not know it. */
        fun of(section: String?): Guide? = entries.find { it.name.lowercase() == section }
    }
}

/** A section like "Nutrition", with the quest it belongs to while that is the current one. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun GuideScreen(guide: Guide, vm: GuideViewModel) {
    // Also on the way back from the quest. The section reads just as well without it, so an error is not shown.
    LifecycleStartEffect(vm) {
        vm.load()
        onStopOrDispose {}
    }
    Scaffold(
        // The form is at the end: keep it above the keyboard.
        modifier = Modifier.imePadding(),
        topBar = {
            TopAppBar(
                navigationIcon = { BackButton() },
                expandedHeight = titleBarHeight,
                title = { ScreenTitle(stringResource(guide.title), guide.tone, stringResource(guide.subtitle)) },
            )
        },
        contentWindowInsets = WindowInsets(0),
    ) { padding ->
        // Relationships wait for the business quest, and stay closed until the API has told that it is finished.
        if (guide == Guide.Relationships && vm.path?.relationshipsUnlocked != true) {
            val modifier = Modifier.padding(padding).fillMaxSize()
            when {
                vm.path != null ->
                    Locked(stringResource(Res.string.relationships_locked), stringResource(Res.string.relationships_locked_text), modifier)
                else -> vm.error?.let {
                    CenteredMessage(it.text()) { TextButton(onClick = vm::load) { Text(stringResource(Res.string.action_retry)) } }
                }
            }
            return@Scaffold
        }
        Column(
            Modifier.padding(padding).fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            vm.path?.current?.takeIf { Guide.of(it.section) == guide }?.let { SectionQuest(it) }
            if (guide.bmi) BmiCard()
            guide.parts.forEach { GuidePart(it) }
            if (guide.products.isNotEmpty()) ProductChecklist(guide.products)
            Text(
                stringResource(guide.note),
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            if (guide.bmi) MeasurementForm(vm)
        }
    }
}

/** The current quest at the top of the section it belongs to. */
@Composable
internal fun SectionQuest(quest: CurrentQuest) = CardFrame {
    Text(
        stringResource(Res.string.quest_kicker, quest.position),
        style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant,
    )
    Text(quest.title, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.ExtraBold)
    QuestProgress(quest, Modifier.padding(top = 12.dp))
    val nav = LocalNavigator.current
    Button(onClick = nav::quests, modifier = Modifier.padding(top = 14.dp)) {
        Text(stringResource(Res.string.level_go_to_quest), fontWeight = FontWeight.Bold)
    }
}

@Composable
private fun GuidePart(part: Guide.Part) = CardFrame {
    Text(stringResource(part.title), style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.ExtraBold)
    part.items.forEach { item ->
        Row(Modifier.padding(top = 10.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Text("•", color = MaterialTheme.colorScheme.primary, fontWeight = FontWeight.Bold, modifier = Modifier.widthIn(min = 12.dp))
            Text(stringResource(item), Modifier.weight(1f))
        }
    }
}
