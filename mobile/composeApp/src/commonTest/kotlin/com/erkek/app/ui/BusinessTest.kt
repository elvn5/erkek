package com.erkek.app.ui

import com.erkek.app.data.Language
import com.erkek.app.data.Niche
import com.erkek.app.data.NicheRecord
import com.erkek.app.ui.business.Numbers
import com.erkek.app.ui.business.Range
import com.erkek.app.ui.business.Totals
import com.erkek.app.ui.business.amount
import com.erkek.app.ui.business.forecast
import com.erkek.app.ui.business.niceStep
import com.erkek.app.ui.business.periods
import com.erkek.app.ui.business.typed
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull
import kotlinx.datetime.LocalDate

class BusinessTest {
    private val coffee = Niche("a", "Coffee", 200.0, 80.0, 20.0, 900, 60_000.0, 300_000.0)

    private fun record(day: String) = NicheRecord("a", day, 1000.0, 300.0, 200.0, 20, 5)

    @Test
    fun aNicheIsForecastAsOnTheSite() {
        val f = coffee.forecast()
        assertEquals(listOf(180_000.0, 150_000.0, 30_000.0), listOf(f.revenue, f.costs, f.profit))
        assertEquals(listOf<Double?>(600.0, 10.0, 0.2), listOf(f.breakEven, f.payback, f.yearReturn))
        val loss = coffee.copy(price = 90.0).forecast()
        assertNull(loss.breakEven)
        assertNull(loss.payback)
        val nothing = Niche("", "", 0.0, 0.0, 0.0, 0, 0.0, 0.0).forecast()
        assertEquals(listOf(null, 0.0, 0.0, null), listOf(nothing.profitability, nothing.breakEven, nothing.payback, nothing.yearReturn))
    }

    @Test
    fun metricsAreCountedWithoutDividingByNothing() {
        val t = Totals(listOf(record("2026-01-01"), record("2026-01-02")))
        assertEquals(listOf<Double?>(1000.0, 0.5, 200.0, 0.25, 40.0), listOf(t.profit, t.profitability, t.averageSale, t.conversion, t.customerCost))
        assertNull(Totals(emptyList()).conversion)
    }

    @Test
    fun everyDayGetsIntoOnePeriod() {
        val days = periods(listOf(record("2026-02-28"), record("2026-03-01")), Range.Days, LocalDate(2026, 3, 1))
        assertEquals(14, days.size)
        assertEquals(listOf(0.0, 1000.0, 1000.0), days.takeLast(3).map { it.income })
        val weeks = periods(emptyList(), Range.Weeks, LocalDate(2026, 3, 1))
        assertEquals(LocalDate(2026, 2, 23), weeks.last().from)
        assertEquals(LocalDate(2026, 2, 22), weeks[10].to)
        val months = periods(listOf(record("2025-04-01"), record("2025-03-31")), Range.Months, LocalDate(2026, 3, 31))
        assertEquals(1000.0, months.first().income)
        assertEquals(LocalDate(2026, 2, 28), months[10].to)
    }

    @Test
    fun amountsAreReadAndWritten() {
        assertEquals(listOf<Double?>(0.0, 1200.5, 7.25), listOf("", " 1 200,5 ", "7.25").map { amount(it, 1e9) })
        for (wrong in listOf("-1", "abc", "1.234", "1e3", "2000000000")) assertNull(amount(wrong, 1e9), wrong)
        assertNull(amount("1.5", 10.0, whole = true))
        assertEquals(listOf("1200", "7.25", "0.5", "0.05"), listOf(1200.0, 7.25, 0.5, 0.05).map(::typed))
        assertEquals(listOf(50.0, 2.0), listOf(niceStep(100.0, 4), niceStep(7.0, 5)))
    }

    @Test
    fun numbersFollowTheLanguage() {
        val en = Numbers(Language.English)
        assertEquals(listOf("−1,234,567", "99.5", "0", "100"), listOf(-1_234_567.0, 99.5, -0.001, 100.0).map(en::money))
        assertEquals(listOf("999", "1.2K", "−34K", "1.5M"), listOf(999.0, 1250.0, -34_900.0, 1_500_000.0).map(en::short))
        assertEquals(listOf("12.5%", "−20%"), listOf(0.125, -0.2).map(en::percent))
        val ru = Numbers(Language.Russian)
        assertEquals(listOf("30\u00A0000", "12,5%", "300 тыс."), listOf(ru.money(30_000.0), ru.percent(0.125), ru.short(300_000.0)))
    }
}
