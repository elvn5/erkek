package com.erkek.app.ui.business

import com.erkek.app.data.Language
import com.erkek.app.data.Niche
import com.erkek.app.data.NicheRecord
import kotlin.math.abs
import kotlin.math.ceil
import kotlin.math.floor
import kotlin.math.log10
import kotlin.math.max
import kotlin.math.pow
import kotlin.math.roundToLong
import kotlinx.datetime.DateTimeUnit
import kotlinx.datetime.LocalDate
import kotlinx.datetime.minus
import kotlinx.datetime.number
import kotlinx.datetime.plus

// The same maths as on the site, see web/projects/web/src/app/core/business.ts.

const val MAX_MONEY = 1_000_000_000.0
const val MAX_COUNT = 1_000_000.0

/** Unused parts of a month's plan are null: a niche without sales has no profitability, one that loses never pays off. */
data class Forecast(
    val revenue: Double,
    val costs: Double,
    val profit: Double,
    val profitability: Double?,
    /** Sales a month at which nothing is lost. */
    val breakEven: Double?,
    /** Months until the start has paid off. */
    val payback: Double?,
    /** What a year leaves on top of the start, as a share of it. */
    val yearReturn: Double?,
)

fun Niche.costsAt(sales: Double): Double = fixedCosts + sales * (unitCost + customerCost)

fun Niche.forecast(): Forecast {
    val margin = price - unitCost - customerCost
    val revenue = price * sales
    val costs = costsAt(sales.toDouble())
    val profit = revenue - costs
    return Forecast(
        revenue, costs, profit,
        profitability = if (revenue > 0) profit / revenue else null,
        // A hair less, so that 0.1 + 0.2 does not ask for one more sale.
        breakEven = if (margin > 0) max(ceil(fixedCosts / margin - 1e-9), 0.0) else if (fixedCosts > 0 || margin < 0) null else 0.0,
        payback = monthsToReturn(startup, profit),
        yearReturn = if (startup > 0) (profit * 12 - startup) / startup else null,
    )
}

/** Months of such a profit that bring the money back; null when they never do. */
fun monthsToReturn(money: Double, profit: Double): Double? = when {
    money <= 0 -> if (profit >= 0) 0.0 else null
    profit > 0 -> money / profit
    else -> null
}

class Totals(records: List<NicheRecord>) {
    val revenue = records.sumOf { it.revenue }
    val costs = records.sumOf { it.expenses + it.ads }
    val leads = records.sumOf { it.leads }
    val sales = records.sumOf { it.sales }
    private val ads = records.sumOf { it.ads }
    val profit = revenue - costs
    val profitability = if (revenue > 0) profit / revenue else null
    val averageSale = if (sales > 0) revenue / sales else null
    val conversion = if (leads > 0) sales.toDouble() / leads else null
    val customerCost = if (sales > 0) ads / sales else null
}

enum class Range(val columns: Int) { Days(14), Weeks(12), Months(12) }

data class Period(val from: LocalDate, val to: LocalDate, val income: Double, val outcome: Double)

/** The latest periods up to [today], the empty ones too. */
fun periods(records: List<NicheRecord>, range: Range, today: LocalDate): List<Period> = List(range.columns) { i ->
    val back = range.columns - 1 - i
    val (from, to) = when (range) {
        Range.Days -> today.minus(back, DateTimeUnit.DAY).let { it to it }
        Range.Weeks -> today.minus(back * 7, DateTimeUnit.DAY).let { it.minus(6, DateTimeUnit.DAY) to it }
        Range.Months -> LocalDate(today.year, today.month.number, 1).minus(back, DateTimeUnit.MONTH)
            .let { it to it.plus(1, DateTimeUnit.MONTH).minus(1, DateTimeUnit.DAY) }
    }
    val t = Totals(records.within(from, to))
    Period(from, to, t.revenue, t.costs)
}

/** ISO dates sort as text. */
fun List<NicheRecord>.within(from: LocalDate, to: LocalDate): List<NicheRecord> = filter { it.day >= from.toString() && it.day <= to.toString() }

/** What was typed as a number from 0 to [max]; nothing is 0, null is anything else. Spaces may part the thousands. */
fun amount(text: String, max: Double, whole: Boolean = false): Double? {
    val s = text.filterNot { it.isWhitespace() }.replace(',', '.')
    if (s.isEmpty()) return 0.0
    if (!Regex(if (whole) """\d+""" else """\d+(\.\d{1,2})?""").matches(s)) return null
    return s.toDouble().takeIf { it <= max }
}

/** 1200.0 as it is typed: "1200". */
fun typed(n: Double): String = if (n == floor(n)) n.toLong().toString() else fixed(n, 2).trimEnd('0')

/** A round step that cuts [span] into about [parts]. */
fun niceStep(span: Double, parts: Int): Double {
    val raw = max(span, 1e-9) / parts
    val power = 10.0.pow(floor(log10(raw)))
    return (listOf(1, 2, 5).find { it * power >= raw } ?: 10) * power
}

private fun fixed(n: Double, digits: Int): String {
    val scale = 10.0.pow(digits).toLong()
    val all = (n * scale).roundToLong()
    return if (digits == 0) "$all" else "${all / scale}.${(all % scale).toString().padStart(digits, '0')}"
}

/** Numbers as [language] writes them. */
class Numbers(private val language: Language) {
    private val group = when (language) {
        Language.English -> ","
        Language.Turkish -> "."
        else -> "\u00A0"
    }
    private val point = if (language == Language.English) "." else ","

    /** "−1,250", "99.5": no currency, and hundredths only in small sums. */
    fun money(n: Double): String {
        val digits = if (abs(n) < 100) 2 else 0
        val text = fixed(abs(n), digits)
        val whole = text.substringBefore('.').reversed().chunked(3).joinToString(group.reversed()).reversed()
        val rest = text.substringAfter('.', "").trimEnd('0')
        val sign = if (n < 0 && text.any { it in '1'..'9' }) "−" else ""
        return sign + whole + if (rest.isEmpty()) "" else point + rest
    }

    fun count(n: Int): String = money(n.toDouble())

    /** "1.2K", for an axis or a coin. */
    fun short(n: Double): String {
        val a = abs(n)
        if (a < 1000) return money(n)
        val (v, unit) = if (a < 1_000_000) a / 1000 to thousand else a / 1_000_000 to million
        val cut = if (v < 10) floor(v * 10 + 1e-9) / 10 else floor(v + 1e-9)
        return (if (n < 0) "−" else "") + money(cut) + unit
    }

    /** 0.125 is "12.5%". */
    fun percent(share: Double): String {
        val v = (share * 1000).roundToLong() / 10.0
        val text = fixed(abs(v), 1).removeSuffix(".0").replace(".", point)
        return (if (v < 0) "−" else "") + text + "%"
    }

    private val thousand = when (language) {
        Language.Russian -> " тыс."
        Language.Kyrgyz -> " миң"
        Language.Turkish -> " B"
        Language.English -> "K"
    }
    private val million = when (language) {
        Language.Russian, Language.Kyrgyz -> " млн"
        Language.Turkish -> " Mn"
        Language.English -> "M"
    }
}

private fun Int.two() = toString().padStart(2, '0')

/** "05.12", for a month "12.26". */
fun LocalDate.label(month: Boolean = false): String =
    if (month) "${this.month.number.two()}.${(year % 100).two()}" else "${day.two()}.${this.month.number.two()}"
