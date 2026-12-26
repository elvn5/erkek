package com.erkek.app.ui.business

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.relocation.BringIntoViewRequester
import androidx.compose.foundation.relocation.bringIntoViewRequester
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowLeft
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowRight
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.LifecycleStartEffect
import com.erkek.app.data.Niche
import com.erkek.app.resources.*
import com.erkek.app.ui.CenteredMessage
import com.erkek.app.ui.PrimaryButton
import com.erkek.app.ui.quests.CardFrame
import com.erkek.app.ui.quests.QuestGold
import com.erkek.app.ui.quests.SectionQuest
import com.erkek.app.ui.resolve
import com.erkek.app.ui.social.BackButton
import com.erkek.app.ui.social.LocalContainer
import com.erkek.app.ui.social.LocalSnackbar
import com.erkek.app.ui.social.SocialTabs
import com.erkek.app.ui.social.rememberTab
import com.erkek.app.ui.text
import kotlin.math.ceil
import kotlin.math.max
import kotlinx.coroutines.launch
import kotlinx.datetime.DateTimeUnit
import kotlinx.datetime.LocalDate
import kotlinx.datetime.minus
import kotlinx.datetime.number
import kotlinx.datetime.plus
import org.jetbrains.compose.resources.StringResource
import org.jetbrains.compose.resources.getString
import org.jetbrains.compose.resources.stringResource

private const val CASH_MONTHS = 24
private const val LATEST = 10

/** "Business": what a niche would bring, the bets on the saved niches, and what they really bring. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun BusinessScreen(vm: BusinessViewModel) {
    // Also on the way back from the quest.
    LifecycleStartEffect(vm) {
        vm.load()
        onStopOrDispose {}
    }
    val snackbar = LocalSnackbar.current
    LaunchedEffect(vm) { vm.errors.collect { snackbar.showSnackbar(it.resolve()) } }
    val language by LocalContainer.current.preferences.language.collectAsState()
    val numbers = remember(language) { Numbers(language) }
    var tab by rememberTab()
    Scaffold(
        modifier = Modifier.imePadding(),
        topBar = {
            Column {
                TopAppBar(
                    navigationIcon = { BackButton() },
                    title = {
                        Column {
                            Text(stringResource(Res.string.business_title), fontWeight = FontWeight.Bold)
                            Text(
                                stringResource(Res.string.business_subtitle),
                                style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant,
                                maxLines = 1, overflow = TextOverflow.Ellipsis,
                            )
                        }
                    },
                )
                SocialTabs(listOf(stringResource(Res.string.business_tab_niches), stringResource(Res.string.business_tab_metrics)), tab) { tab = it }
            }
        },
        contentWindowInsets = WindowInsets(0),
    ) { padding ->
        val error = vm.error
        when {
            vm.loaded -> Column(
                Modifier.padding(padding).fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                vm.path?.current?.takeIf { it.section == "business" }?.let { SectionQuest(it) }
                if (tab == 0) NichesTab(vm, numbers) else MetricsTab(vm, numbers) { tab = 0 }
                Muted(stringResource(Res.string.business_note))
            }
            error != null -> Box(Modifier.padding(padding)) {
                CenteredMessage(error.text()) { TextButton(onClick = vm::load) { Text(stringResource(Res.string.action_retry)) } }
            }
            else -> Box(Modifier.fillMaxSize().padding(padding), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
        }
    }
}

// ---- niches and bets ----

@Composable
private fun ColumnScope.NichesTab(vm: BusinessViewModel, numbers: Numbers) {
    val scope = rememberCoroutineScope()
    val calculator = remember { BringIntoViewRequester() }
    val bets = remember { BringIntoViewRequester() }
    Column(Modifier.bringIntoViewRequester(calculator)) { Calculator(vm, numbers) { scope.launch { bets.bringIntoView() } } }
    Column(Modifier.bringIntoViewRequester(bets)) { Bets(vm, numbers) { scope.launch { calculator.bringIntoView() } } }
}

@Composable
private fun Calculator(vm: BusinessViewModel, numbers: Numbers, onSaved: () -> Unit) = CardFrame {
    val focus = LocalFocusManager.current
    val snackbar = LocalSnackbar.current
    val scope = rememberCoroutineScope()
    val editing = vm.editing
    Row(verticalAlignment = Alignment.CenterVertically) {
        Heading(Res.string.business_calc, Modifier.weight(1f))
        if (editing != null) TextButton(onClick = { vm.edit(null) }) { Text(stringResource(Res.string.business_new)) }
    }
    Muted(if (editing != null) stringResource(Res.string.business_editing, editing.name) else stringResource(Res.string.business_example))
    OutlinedTextField(
        vm.name, { vm.name = it.take(60) },
        label = { Text(stringResource(Res.string.business_name)) },
        placeholder = { Text(stringResource(Res.string.business_name_hint)) },
        singleLine = true,
        keyboardOptions = KeyboardOptions(imeAction = ImeAction.Next),
        modifier = Modifier.fillMaxWidth().padding(top = 12.dp),
    )
    Pairs(PlanField.entries) { field ->
        NumberField(vm.plan.getValue(field), { vm.type(field, it) }, field.label, numbers, field.whole)
    }

    val plan = vm.planned
    val f = plan.forecast()
    Spacer(Modifier.height(16.dp))
    Hero(stringResource(Res.string.business_profit_month), numbers.money(f.profit), f.profit)
    Tiles(
        stringResource(Res.string.business_payback) to months(f.payback, numbers),
        stringResource(Res.string.business_profitability) to (f.profitability?.let(numbers::percent) ?: "—"),
        stringResource(Res.string.business_year_return) to (f.yearReturn?.let(numbers::percent) ?: "—"),
    )
    PrimaryButton(
        stringResource(Res.string.business_save),
        onClick = {
            focus.clearFocus()
            vm.saveNiche { new, bet ->
                if (new) onSaved()
                scope.launch { snackbar.showSnackbar(getString(if (bet) Res.string.measure_saved else Res.string.business_saved_bet)) }
            }
        },
        modifier = Modifier.padding(top = 14.dp),
        enabled = vm.canSaveNiche, busy = vm.busy,
    )

    Heading(Res.string.business_needed, Modifier.padding(top = 24.dp))
    Muted(stringResource(Res.string.business_needed_hint))
    BreakEvenChart(plan, numbers, { vm.type(PlanField.Sales, "$it") }, Modifier.padding(top = 12.dp))

    Heading(Res.string.business_cash, Modifier.padding(top = 24.dp, bottom = 12.dp))
    val columns = List(CASH_MONTHS + 1) { i ->
        val sum = f.profit * i - plan.startup
        ChartColumn("$i", if (i == 0) stringResource(Res.string.business_start) else stringResource(Res.string.business_month_n, "$i"), max(sum, 0.0), max(-sum, 0.0))
    }
    ColumnsChart(
        columns, numbers, stringResource(Res.string.business_total),
        flag = f.payback?.takeIf { it > 0 && it <= CASH_MONTHS }?.let { ceil(it - 1e-9).toInt() to stringResource(Res.string.business_paid_off) },
    )
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun Bets(vm: BusinessViewModel, numbers: Numbers, onEdit: () -> Unit) = CardFrame {
    val focus = LocalFocusManager.current
    var deleting by remember { mutableStateOf<Niche?>(null) }
    Heading(Res.string.business_bets)
    if (vm.niches.isEmpty()) {
        Muted(stringResource(Res.string.business_bets_empty))
        return@CardFrame
    }
    Muted(stringResource(Res.string.business_bets_hint))
    BetField(vm.niches, vm.open, numbers, vm::toggle, Modifier.padding(vertical = 8.dp))
    val bets = vm.niches.filter { it.stake > 0 }
    val stake = bets.sumOf { it.stake }
    val profit = bets.sumOf { it.forecast().profit }
    Tiles(
        stringResource(Res.string.business_bet_total) to numbers.money(stake),
        stringResource(Res.string.business_bet_profit) to numbers.money(profit),
        stringResource(Res.string.business_bet_back) to if (stake > 0) months(monthsToReturn(stake, profit), numbers) else "—",
    )
    Spacer(Modifier.height(8.dp))
    vm.niches.forEach { niche ->
        HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
        val month = niche.forecast().profit
        val bet = niche.stake > 0
        Row(
            Modifier.fillMaxWidth().clickable { vm.toggle(niche.id) }.padding(vertical = 12.dp),
            horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically,
        ) {
            Column(Modifier.weight(1f)) {
                Text(niche.name, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                Text(stringResource(Res.string.business_sum_month, numbers.money(month)), style = MaterialTheme.typography.bodySmall, color = signed(month))
            }
            Text(
                if (bet) numbers.money(niche.stake) else stringResource(Res.string.business_no_bet),
                Modifier.background(if (bet) QuestGold else MaterialTheme.colorScheme.surfaceContainerHigh, CircleShape).padding(horizontal = 12.dp, vertical = 4.dp),
                color = if (bet) Color(0xFF3D2B00) else MaterialTheme.colorScheme.onSurfaceVariant,
                fontWeight = if (bet) FontWeight.Bold else FontWeight.Normal,
                style = MaterialTheme.typography.bodyMedium,
            )
        }
        if (vm.open == niche.id) {
            val value = amount(vm.stake, MAX_MONEY)
            NumberField(
                vm.stake, { vm.stake = it }, Res.string.business_bet_place, numbers,
                hint = stringResource(Res.string.business_start_costs, numbers.money(niche.startup)),
            )
            FlowRow(Modifier.padding(bottom = 12.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                fun place(sum: Double) {
                    focus.clearFocus()
                    vm.bet(niche, sum)
                }
                Button(onClick = { value?.let { place(it) } }, enabled = !vm.busy && value != null && value > 0) { Text(stringResource(Res.string.business_bet_place)) }
                if (niche.startup > 0 && niche.stake != niche.startup) {
                    OutlinedButton(onClick = { place(niche.startup) }, enabled = !vm.busy) { Text(stringResource(Res.string.business_bet_cover)) }
                }
                if (bet) OutlinedButton(onClick = { place(0.0) }, enabled = !vm.busy) { Text(stringResource(Res.string.business_bet_take)) }
                OutlinedButton(onClick = { vm.edit(niche.id); onEdit() }) { Text(stringResource(Res.string.business_open_calc)) }
                OutlinedButton(onClick = { deleting = niche }, enabled = !vm.busy) {
                    Text(stringResource(Res.string.action_delete), color = MaterialTheme.colorScheme.error)
                }
            }
        }
    }
    deleting?.let { niche ->
        AlertDialog(
            onDismissRequest = { deleting = null },
            title = { Text(stringResource(Res.string.business_delete_title)) },
            text = { Text(stringResource(Res.string.business_delete_text, niche.name)) },
            confirmButton = {
                TextButton(onClick = { deleting = null; vm.deleteNiche(niche) }) {
                    Text(stringResource(Res.string.action_delete), color = MaterialTheme.colorScheme.error)
                }
            },
            dismissButton = { TextButton(onClick = { deleting = null }) { Text(stringResource(Res.string.action_cancel)) } },
        )
    }
}

// ---- metrics ----

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun ColumnScope.MetricsTab(vm: BusinessViewModel, numbers: Numbers, onCalculate: () -> Unit) {
    if (vm.niches.isEmpty()) {
        CardFrame {
            Muted(stringResource(Res.string.business_no_niches))
            Button(onClick = onCalculate, modifier = Modifier.padding(top = 12.dp)) { Text(stringResource(Res.string.business_to_calc)) }
        }
        return
    }
    val scope = rememberCoroutineScope()
    val form = remember { BringIntoViewRequester() }
    var range by remember { mutableStateOf(Range.Days) }
    val chosen = vm.metricsOf
    val records = if (chosen == null) vm.records else vm.records.filter { it.nicheId == chosen }

    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        FilterChip(chosen == null, { vm.showMetrics(null) }, { Text(stringResource(Res.string.business_all)) })
        vm.niches.forEach { n ->
            FilterChip(chosen == n.id, { vm.showMetrics(n.id) }, { Text(n.name, maxLines = 1, overflow = TextOverflow.Ellipsis) })
        }
    }
    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        for ((r, label) in listOf(Range.Days to Res.string.business_days, Range.Weeks to Res.string.business_weeks, Range.Months to Res.string.business_year)) {
            FilterChip(range == r, { range = r }, { Text(stringResource(label)) })
        }
    }

    val today = vm.today
    val periods = periods(records, range, today)
    val sum = Totals(records.within(periods.first().from, periods.last().to))
    CardFrame {
        Hero(stringResource(Res.string.business_profit), numbers.money(sum.profit), sum.profit)
        Tiles(
            stringResource(Res.string.business_revenue) to numbers.money(sum.revenue),
            stringResource(Res.string.business_costs) to numbers.money(sum.costs),
            stringResource(Res.string.business_profitability) to (sum.profitability?.let(numbers::percent) ?: "—"),
            stringResource(Res.string.business_average) to (sum.averageSale?.let(numbers::money) ?: "—"),
            stringResource(Res.string.business_conversion) to (sum.conversion?.let(numbers::percent) ?: "—"),
            stringResource(Res.string.business_customer) to (sum.customerCost?.let(numbers::money) ?: "—"),
        )
    }
    CardFrame {
        Heading(Res.string.business_flow)
        val names = ColumnNames(stringResource(Res.string.business_revenue), stringResource(Res.string.business_costs), stringResource(Res.string.business_profit))
        Row(Modifier.padding(vertical = 8.dp), horizontalArrangement = Arrangement.spacedBy(16.dp)) {
            for ((name, color) in listOf(names.up to Income, names.down to Outcome, names.line to ProfitLine)) {
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                    Box(Modifier.size(9.dp).background(color, CircleShape))
                    Muted(name)
                }
            }
        }
        val columns = periods.map {
            val label = it.from.label(range == Range.Months)
            ChartColumn(label, if (range == Range.Weeks) "$label – ${it.to.label()}" else label, it.income, it.outcome, it.income - it.outcome)
        }
        val editable = chosen != null && range == Range.Days
        ColumnsChart(columns, numbers, stringResource(Res.string.business_flow), names = names, onPick = { if (editable) vm.openDay(periods[it].from) })
        if (editable) Muted(stringResource(Res.string.business_flow_hint))
    }
    CardFrame {
        Heading(Res.string.business_funnel, Modifier.padding(bottom = 8.dp))
        FunnelChart(sum.leads, sum.sales, numbers)
    }
    PlanAndFact(vm, numbers)
    CardFrame(Modifier.bringIntoViewRequester(form)) { DayForm(vm, numbers) }

    val latest = records.takeLast(LATEST).reversed()
    if (latest.isNotEmpty()) CardFrame {
        TableRow(listOf("", stringResource(Res.string.business_revenue), stringResource(Res.string.business_costs), stringResource(Res.string.business_profit)), head = true)
        latest.forEach { r ->
            HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
            val costs = r.expenses + r.ads
            TableRow(
                listOf(LocalDate.parse(r.day).label(), numbers.money(r.revenue), numbers.money(costs), numbers.money(r.revenue - costs)),
                note = if (chosen == null) vm.niches.find { it.id == r.nicheId }?.name else null,
                onClick = {
                    vm.showMetrics(r.nicheId)
                    vm.openDay(LocalDate.parse(r.day))
                    scope.launch { form.bringIntoView() }
                },
            )
        }
    }
}

/** The chosen niche against its plan, or together all that have a bet. */
@Composable
private fun PlanAndFact(vm: BusinessViewModel, numbers: Numbers) = CardFrame {
    val niches = vm.niches.filter { if (vm.metricsOf != null) it.id == vm.metricsOf else it.stake > 0 }
    val ids = niches.map { it.id }.toSet()
    val all = vm.records.filter { it.nicheId in ids }
    val today = vm.today
    val month = Totals(all.within(LocalDate(today.year, today.month.number, 1), today))
    val stake = niches.sumOf { it.stake }
    val goals = listOfNotNull(
        Triple(Res.string.business_plan_sales, month.sales.toDouble(), niches.sumOf { it.sales }.toDouble()),
        Triple(Res.string.business_plan_revenue, month.revenue, niches.sumOf { it.forecast().revenue }),
        if (stake > 0) Triple(Res.string.business_plan_bet, Totals(all).profit, stake) else null,
    )
    Heading(Res.string.business_plan)
    goals.forEach { (label, done, plan) ->
        Row(Modifier.padding(top = 12.dp, bottom = 6.dp)) {
            Text(stringResource(label), Modifier.weight(1f), style = MaterialTheme.typography.bodyMedium)
            Text("${numbers.money(done)} / ${numbers.money(plan)}", fontWeight = FontWeight.Bold, style = MaterialTheme.typography.bodyMedium)
        }
        LinearProgressIndicator(
            progress = { if (plan > 0) (done / plan).toFloat().coerceIn(0f, 1f) else 0f },
            modifier = Modifier.fillMaxWidth().height(8.dp),
            color = QuestGold, trackColor = MaterialTheme.colorScheme.outline, strokeCap = StrokeCap.Round, gapSize = 0.dp, drawStopIndicator = {},
        )
    }
}

@Composable
private fun DayForm(vm: BusinessViewModel, numbers: Numbers) {
    val focus = LocalFocusManager.current
    val snackbar = LocalSnackbar.current
    val scope = rememberCoroutineScope()
    Heading(Res.string.business_record)
    if (vm.metricsOf == null) return Muted(stringResource(Res.string.business_choose))
    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
        IconButton(onClick = { vm.openDay(vm.day.minus(1, DateTimeUnit.DAY)) }) {
            Icon(Icons.AutoMirrored.Filled.KeyboardArrowLeft, stringResource(Res.string.business_day_before))
        }
        Text("${vm.day.label()}.${vm.day.year}", Modifier.weight(1f), textAlign = TextAlign.Center, fontWeight = FontWeight.Bold)
        IconButton(onClick = { vm.openDay(vm.day.plus(1, DateTimeUnit.DAY)) }, enabled = vm.day < vm.today) {
            Icon(Icons.AutoMirrored.Filled.KeyboardArrowRight, stringResource(Res.string.business_day_after))
        }
    }
    Pairs(DayField.entries) { field ->
        NumberField(vm.typedDay.getValue(field), { vm.type(field, it) }, field.label, numbers, field.whole)
    }
    val recorded = vm.recorded
    if (recorded != null) Muted(stringResource(Res.string.business_recorded))
    PrimaryButton(
        stringResource(Res.string.action_save),
        onClick = {
            focus.clearFocus()
            vm.saveDay { scope.launch { snackbar.showSnackbar(getString(Res.string.measure_saved)) } }
        },
        modifier = Modifier.padding(top = 12.dp),
        enabled = vm.dayRecord != null, busy = vm.busy,
    )
    if (recorded != null) {
        TextButton(onClick = { vm.deleteDay(recorded) }, enabled = !vm.busy) {
            Text(stringResource(Res.string.business_delete_day), color = MaterialTheme.colorScheme.error)
        }
    }
}

// ---- pieces ----

@Composable
private fun Heading(text: StringResource, modifier: Modifier = Modifier) =
    Text(stringResource(text), modifier, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.ExtraBold)

@Composable
private fun Muted(text: String) =
    Text(text, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)

/** Green for a profit and orange for a loss, dark or light enough to read. */
@Composable
private fun signed(n: Double): Color = when {
    n > 0 -> lerp(Income, MaterialTheme.colorScheme.onSurface, 0.28f)
    n < 0 -> lerp(Outcome, MaterialTheme.colorScheme.onSurface, 0.2f)
    else -> MaterialTheme.colorScheme.onSurface
}

@Composable
private fun months(n: Double?, numbers: Numbers): String = when {
    n == null -> stringResource(Res.string.business_never)
    n == 0.0 -> stringResource(Res.string.business_at_once)
    else -> stringResource(Res.string.business_months, numbers.money(if (n < 100) ceil(n * 10 - 1e-9) / 10 else ceil(n)))
}

/** Two in a row. */
@Composable
private fun <T> Pairs(items: List<T>, content: @Composable (T) -> Unit) = items.chunked(2).forEach { pair ->
    Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
        pair.forEach { Box(Modifier.weight(1f)) { content(it) } }
        if (pair.size == 1) Spacer(Modifier.weight(1f))
    }
}

@Composable
private fun NumberField(
    value: String, onChange: (String) -> Unit, label: StringResource, numbers: Numbers, whole: Boolean = false, hint: String? = null,
) {
    val most = if (whole) MAX_COUNT else MAX_MONEY
    val wrong = amount(value, most, whole) == null
    val note = if (wrong) stringResource(Res.string.business_range, numbers.money(most)) else hint
    OutlinedTextField(
        value, { onChange(it.take(16)) },
        label = { Text(stringResource(label), maxLines = 1, overflow = TextOverflow.Ellipsis) },
        supportingText = note?.let { { Text(it) } },
        isError = wrong,
        singleLine = true,
        keyboardOptions = KeyboardOptions(keyboardType = if (whole) KeyboardType.Number else KeyboardType.Decimal, imeAction = ImeAction.Next),
        modifier = Modifier.fillMaxWidth().padding(top = 8.dp),
    )
}

@Composable
private fun Tile(label: String, modifier: Modifier = Modifier, value: @Composable () -> Unit) =
    Column(modifier.background(MaterialTheme.colorScheme.surface, RoundedCornerShape(12.dp)).padding(horizontal = 14.dp, vertical = 10.dp)) {
        Muted(label)
        value()
    }

@Composable
private fun Hero(label: String, value: String, sign: Double) = Tile(label, Modifier.fillMaxWidth()) {
    Text(value, style = MaterialTheme.typography.headlineMedium, fontWeight = FontWeight.Bold, color = signed(sign))
}

@Composable
private fun Tiles(vararg tiles: Pair<String, String>) = tiles.toList().chunked(2).forEach { pair ->
    Row(Modifier.padding(top = 8.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        pair.forEach { (label, value) ->
            Tile(label, Modifier.weight(1f)) { Text(value, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold) }
        }
    }
}

@Composable
private fun TableRow(cells: List<String>, head: Boolean = false, note: String? = null, onClick: (() -> Unit)? = null) {
    Row(Modifier.fillMaxWidth().then(if (onClick != null) Modifier.clickable(onClick = onClick) else Modifier).padding(vertical = 10.dp)) {
        cells.forEachIndexed { i, cell ->
            Column(Modifier.weight(1f)) {
                Text(
                    cell, Modifier.fillMaxWidth(), textAlign = if (i == 0) TextAlign.Start else TextAlign.End, maxLines = 1,
                    style = MaterialTheme.typography.bodyMedium,
                    color = when {
                        head -> MaterialTheme.colorScheme.onSurfaceVariant
                        i == 0 -> MaterialTheme.colorScheme.primary
                        else -> MaterialTheme.colorScheme.onSurface
                    },
                )
                if (i == 0 && note != null) Muted(note)
            }
        }
    }
}
