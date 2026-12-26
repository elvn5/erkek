package com.erkek.app.ui.business

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.erkek.app.data.AppContainer
import com.erkek.app.data.Niche
import com.erkek.app.data.NicheRecord
import com.erkek.app.data.QuestPath
import com.erkek.app.resources.Res
import com.erkek.app.resources.business_ads
import com.erkek.app.resources.business_customer_cost
import com.erkek.app.resources.business_expenses
import com.erkek.app.resources.business_fixed
import com.erkek.app.resources.business_leads
import com.erkek.app.resources.business_price
import com.erkek.app.resources.business_revenue
import com.erkek.app.resources.business_sales
import com.erkek.app.resources.business_sales_month
import com.erkek.app.resources.business_startup
import com.erkek.app.resources.business_unit_cost
import com.erkek.app.ui.UiError
import com.erkek.app.ui.toUiError
import kotlin.time.Clock
import kotlin.time.ExperimentalTime
import kotlin.uuid.ExperimentalUuidApi
import kotlin.uuid.Uuid
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.flow.receiveAsFlow
import kotlinx.coroutines.launch
import kotlinx.datetime.LocalDate
import kotlinx.datetime.TimeZone
import kotlinx.datetime.todayIn
import org.jetbrains.compose.resources.StringResource

enum class PlanField(val label: StringResource, val whole: Boolean = false, val of: (Niche) -> Double) {
    Price(Res.string.business_price, of = { it.price }),
    UnitCost(Res.string.business_unit_cost, of = { it.unitCost }),
    CustomerCost(Res.string.business_customer_cost, of = { it.customerCost }),
    Sales(Res.string.business_sales_month, whole = true, of = { it.sales.toDouble() }),
    FixedCosts(Res.string.business_fixed, of = { it.fixedCosts }),
    Startup(Res.string.business_startup, of = { it.startup }),
}

enum class DayField(val label: StringResource, val whole: Boolean = false, val of: (NicheRecord) -> Double) {
    Revenue(Res.string.business_revenue, of = { it.revenue }),
    Expenses(Res.string.business_expenses, of = { it.expenses }),
    Ads(Res.string.business_ads, of = { it.ads }),
    Leads(Res.string.business_leads, whole = true, of = { it.leads.toDouble() }),
    Sales(Res.string.business_sales, whole = true, of = { it.sales.toDouble() }),
}

private val Example = Niche("", "", price = 200.0, unitCost = 80.0, customerCost = 20.0, sales = 900, fixedCosts = 60_000.0, startup = 300_000.0)

class BusinessViewModel(private val container: AppContainer) : ViewModel() {
    var path by mutableStateOf<QuestPath?>(null)
        private set
    var loaded by mutableStateOf(false)
        private set
    var error by mutableStateOf<UiError?>(null)
        private set
    var busy by mutableStateOf(false)
        private set
    var niches by mutableStateOf(emptyList<Niche>())
        private set
    /** By day. */
    var records by mutableStateOf(emptyList<NicheRecord>())
        private set
    private val failures = Channel<UiError>(Channel.BUFFERED)
    /** What went wrong with saving, to be shown once. */
    val errors = failures.receiveAsFlow()

    fun load() {
        error = null
        viewModelScope.launch { runCatching { container.api.quests() }.onSuccess { path = it } }
        viewModelScope.launch {
            runCatching { container.api.business() }
                .onSuccess {
                    niches = it.niches
                    records = it.records
                    // First the biggest bet.
                    if (!loaded) showMetrics(it.niches.maxByOrNull { n -> n.stake }?.id)
                    loaded = true
                }
                .onFailure { error = it.toUiError() }
        }
    }

    private fun <T> send(request: suspend () -> T, done: (T) -> Unit) {
        if (busy) return
        busy = true
        viewModelScope.launch {
            runCatching { request() }.onSuccess(done).onFailure { failures.trySend(it.toUiError()) }
            busy = false
        }
    }

    // ---- calculator ----

    private var editingId by mutableStateOf<String?>(null)
    /** The niche open in the calculator; null for a new one. */
    val editing: Niche? get() = niches.find { it.id == editingId }
    var name by mutableStateOf("")
    var plan by mutableStateOf(planOf(Example))
        private set

    private fun planOf(niche: Niche) = PlanField.entries.associateWith { typed(it.of(niche)) }

    fun type(field: PlanField, text: String) {
        plan = plan + (field to text)
    }

    /** Opens a niche in the calculator, or the example again. */
    fun edit(id: String?) {
        editingId = id
        name = editing?.name.orEmpty()
        plan = planOf(editing ?: Example)
    }

    private fun read(field: PlanField) = amount(plan.getValue(field), if (field.whole) MAX_COUNT else MAX_MONEY, field.whole)

    /** The numbers in the calculator; a field with a mistake counts as nothing. */
    val planned: Niche
        get() = Niche(
            id = editingId.orEmpty(),
            name = name.trim(),
            price = read(PlanField.Price) ?: 0.0,
            unitCost = read(PlanField.UnitCost) ?: 0.0,
            customerCost = read(PlanField.CustomerCost) ?: 0.0,
            sales = read(PlanField.Sales)?.toInt() ?: 0,
            fixedCosts = read(PlanField.FixedCosts) ?: 0.0,
            startup = read(PlanField.Startup) ?: 0.0,
            stake = editing?.stake ?: 0.0,
        )

    val canSaveNiche: Boolean get() = name.isNotBlank() && PlanField.entries.all { read(it) != null }

    @OptIn(ExperimentalUuidApi::class)
    fun saveNiche(onSaved: (new: Boolean, bet: Boolean) -> Unit) {
        if (!canSaveNiche) return
        val new = editing == null
        val niche = if (new) planned.copy(id = Uuid.random().toString()) else planned
        send({ container.api.putNiche(niche) }) {
            put(it)
            editingId = it.id
            if (new) show(it)
            if (metricsOf == null && niches.size == 1) showMetrics(it.id)
            onSaved(new, it.stake > 0)
        }
    }

    private fun put(niche: Niche) {
        niches = if (niches.any { it.id == niche.id }) niches.map { if (it.id == niche.id) niche else it } else niches + niche
    }

    // ---- bets ----

    /** The niche whose bet is being placed. */
    var open by mutableStateOf<String?>(null)
        private set
    var stake by mutableStateOf("")

    fun toggle(id: String) {
        if (open == id) open = null else niches.find { it.id == id }?.let(::show)
    }

    /** With its bet, or with the cost of the start while there is none. */
    private fun show(niche: Niche) {
        open = niche.id
        stake = typed(if (niche.stake > 0) niche.stake else niche.startup)
    }

    fun bet(niche: Niche, sum: Double) = send({ container.api.putNiche(niche.copy(stake = sum)) }) {
        put(it)
        show(it)
    }

    fun deleteNiche(niche: Niche) = send({ container.api.deleteNiche(niche.id) }) {
        niches = niches.filter { it.id != niche.id }
        records = records.filter { it.nicheId != niche.id }
        if (editingId == niche.id) edit(null)
        if (open == niche.id) open = null
        if (metricsOf == niche.id) showMetrics(null)
    }

    // ---- metrics ----

    @OptIn(ExperimentalTime::class)
    val today: LocalDate get() = Clock.System.todayIn(TimeZone.currentSystemDefault())

    /** The niche the metrics are of; null for all of them. */
    var metricsOf by mutableStateOf<String?>(null)
        private set
    var day by mutableStateOf(today)
        private set
    var typedDay by mutableStateOf(DayField.entries.associateWith { "" })
        private set

    val recorded: NicheRecord? get() = records.find { it.nicheId == metricsOf && it.day == day.toString() }

    fun showMetrics(id: String?) {
        metricsOf = id
        openDay(day)
    }

    /** The form shows what is recorded on the day. */
    fun openDay(value: LocalDate) {
        day = value
        val record = recorded
        typedDay = DayField.entries.associateWith { f -> record?.let { typed(f.of(it)) }.orEmpty() }
    }

    fun type(field: DayField, text: String) {
        typedDay = typedDay + (field to text)
    }

    /** What the form says; null while something in it is wrong. An empty form is a slip: a day without business has a 0. */
    val dayRecord: NicheRecord?
        get() {
            val niche = metricsOf ?: return null
            if (typedDay.values.all { it.isBlank() }) return null
            val read = DayField.entries.associateWith { amount(typedDay.getValue(it), if (it.whole) MAX_COUNT else MAX_MONEY, it.whole) ?: return null }
            return NicheRecord(
                niche, day.toString(),
                revenue = read.getValue(DayField.Revenue),
                expenses = read.getValue(DayField.Expenses),
                ads = read.getValue(DayField.Ads),
                leads = read.getValue(DayField.Leads).toInt(),
                sales = read.getValue(DayField.Sales).toInt(),
            )
        }

    fun saveDay(onSaved: () -> Unit) {
        val record = dayRecord ?: return
        send({ container.api.putNicheRecord(record) }) { saved ->
            records = (without(saved) + saved).sortedBy { it.day }
            onSaved()
        }
    }

    fun deleteDay(record: NicheRecord) = send({ container.api.deleteNicheRecord(record) }) {
        records = without(record)
        openDay(day)
    }

    private fun without(record: NicheRecord) = records.filter { it.nicheId != record.nicheId || it.day != record.day }
}
