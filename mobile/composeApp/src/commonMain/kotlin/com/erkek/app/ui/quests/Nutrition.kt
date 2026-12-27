package com.erkek.app.ui.quests

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Checkbox
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.unit.dp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.erkek.app.data.AppContainer
import com.erkek.app.data.Measurement
import com.erkek.app.data.QuestPath
import com.erkek.app.resources.Res
import com.erkek.app.resources.action_save
import com.erkek.app.resources.measure_bmi
import com.erkek.app.resources.measure_bmi_range
import com.erkek.app.resources.measure_hint
import com.erkek.app.resources.measure_saved
import com.erkek.app.resources.measure_title
import com.erkek.app.resources.measure_weight
import com.erkek.app.resources.measure_weight_range
import com.erkek.app.resources.nutrition_eaten
import com.erkek.app.resources.nutrition_products
import com.erkek.app.resources.quest_complete
import com.erkek.app.resources.quest_complete_next
import com.erkek.app.ui.PrimaryButton
import com.erkek.app.ui.UiError
import com.erkek.app.ui.resolve
import com.erkek.app.ui.social.LocalContainer
import com.erkek.app.ui.social.LocalSnackbar
import com.erkek.app.ui.toUiError
import kotlin.time.Clock
import kotlin.time.ExperimentalTime
import kotlinx.coroutines.launch
import kotlinx.datetime.TimeZone
import kotlinx.datetime.todayIn
import org.jetbrains.compose.resources.StringResource
import org.jetbrains.compose.resources.getString
import org.jetbrains.compose.resources.stringResource

class GuideViewModel(private val container: AppContainer, private val guide: Guide) : ViewModel() {
    var path by mutableStateOf<QuestPath?>(null)
        private set
    var busy by mutableStateOf(false)
        private set
    var bmi by mutableStateOf("")
    var weight by mutableStateOf("")

    init {
        if (guide.bmi) viewModelScope.launch {
            runCatching { container.api.measurement() }.onSuccess {
                // Not over what is being typed already.
                if (it != null && bmi.isEmpty() && weight.isEmpty()) {
                    bmi = it.bmi.toString().removeSuffix(".0")
                    weight = it.weight.toString().removeSuffix(".0")
                }
            }
        }
    }

    /** Only for a section that must know the quests to open. */
    var error by mutableStateOf<UiError?>(null)
        private set

    fun load() {
        error = null
        viewModelScope.launch {
            runCatching { container.api.quests() }.onSuccess { path = it }.onFailure { error = it.toUiError() }
        }
    }

    /** What the fields say, or null while one of them is not filled in properly. */
    val measurement: Measurement?
        get() {
            return Measurement(decimal(bmi, 10.0, 80.0) ?: return null, decimal(weight, 20.0, 400.0) ?: return null)
        }

    /** [onSaved] gets the quests, and whether that finished the one of this section. */
    fun save(onSaved: (QuestPath, finished: Boolean) -> Unit, onError: (UiError) -> Unit) {
        val measured = measurement
        if (busy || measured == null) return
        busy = true
        viewModelScope.launch {
            runCatching { container.api.addMeasurement(measured).quests }
                .onSuccess {
                    val before = path
                    path = it
                    onSaved(it, Guide.of(before?.current?.section) == guide && it.completed.size > before!!.completed.size)
                }
                .onFailure { onError(it.toUiError()) }
            busy = false
        }
    }
}

/** A number from [min] to [max] written with a comma or a point; null for anything else. */
internal fun decimal(text: String, min: Double, max: Double): Double? =
    text.trim().replace(',', '.').takeIf { Regex("""\d+(\.\d+)?""").matches(it) }?.toDouble()?.takeIf { it in min..max }

@OptIn(ExperimentalTime::class)
private fun today() = Clock.System.todayIn(TimeZone.currentSystemDefault()).toString()

/** The products to eat in a day. What is ticked stays on the device, and a new day starts from an empty list. */
@Composable
internal fun ProductChecklist(products: List<StringResource>) = CardFrame {
    val preferences = LocalContainer.current.preferences
    var eaten by remember { mutableStateOf(preferences.eatenProducts(today())) }
    Text(stringResource(Res.string.nutrition_products), style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.ExtraBold)
    Text(
        stringResource(Res.string.nutrition_eaten, eaten.size, products.size),
        style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant,
        modifier = Modifier.padding(top = 4.dp, bottom = 8.dp),
    )
    products.forEachIndexed { i, product ->
        val done = i in eaten
        Row(
            Modifier.fillMaxWidth().toggleable(done, role = Role.Checkbox) {
                // Read again: the day may have changed since the screen was opened.
                val now = preferences.eatenProducts(today())
                eaten = if (i in now) now - i else now + i
                preferences.setEatenProducts(today(), eaten)
            }.padding(vertical = 10.dp),
            horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically,
        ) {
            Checkbox(done, onCheckedChange = null)
            Text(
                stringResource(product),
                color = if (done) MaterialTheme.colorScheme.onSurfaceVariant else MaterialTheme.colorScheme.onSurface,
                textDecoration = if (done) TextDecoration.LineThrough else null,
            )
        }
    }
}

/** The body mass index and the weight. An index high enough finishes the quest that waits for it. */
@Composable
internal fun MeasurementForm(vm: GuideViewModel) = CardFrame {
    val snackbar = LocalSnackbar.current
    val scope = rememberCoroutineScope()
    val focus = LocalFocusManager.current
    Text(stringResource(Res.string.measure_title), style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.ExtraBold)
    // Only while the quest waits for the index.
    if (vm.path?.current?.bmiAbove != null) {
        Text(
            stringResource(Res.string.measure_hint),
            style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant,
            modifier = Modifier.padding(top = 4.dp),
        )
    }
    DecimalField(vm.bmi, { vm.bmi = it }, Res.string.measure_bmi, Res.string.measure_bmi_range, decimal(vm.bmi, 10.0, 80.0) == null, ImeAction.Next)
    DecimalField(vm.weight, { vm.weight = it }, Res.string.measure_weight, Res.string.measure_weight_range, decimal(vm.weight, 20.0, 400.0) == null, ImeAction.Done)
    PrimaryButton(
        stringResource(Res.string.action_save),
        onClick = {
            focus.clearFocus()
            vm.save(
                onSaved = { path, finished ->
                    val text = when {
                        !finished -> Res.string.measure_saved
                        path.current != null -> Res.string.quest_complete_next
                        else -> Res.string.quest_complete
                    }
                    scope.launch { snackbar.showSnackbar(getString(text)) }
                },
                onError = { scope.launch { snackbar.showSnackbar(it.resolve()) } },
            )
        },
        modifier = Modifier.padding(top = 12.dp),
        enabled = vm.measurement != null,
        busy = vm.busy,
    )
}

@Composable
private fun DecimalField(
    value: String, onChange: (String) -> Unit, label: StringResource, range: StringResource, wrong: Boolean, next: ImeAction,
) =
    OutlinedTextField(
        value, { onChange(it.take(6)) },
        label = { Text(stringResource(label)) },
        supportingText = { Text(stringResource(range)) },
        isError = wrong && value.isNotEmpty(),
        singleLine = true,
        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal, imeAction = next),
        modifier = Modifier.fillMaxWidth().padding(top = 12.dp),
    )
