package de.toniammersee.planer.nativeplugin

import org.json.JSONArray
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Test

class PayCheckTest {
    private fun p(title: String, text: String, app: String = "Bank") = PayCheck.parse(title, text, app)?.let { it.cents to it.who }

    @Test fun zahlungen() {
        assertEquals(1234L to "Testmarkt", p("Testmarkt", "12,34 € mit Visa ••1234", "Google Wallet"))
        assertEquals(1234L to "Testmarkt GmbH", p("Kartenzahlung", "Du hast 12,34 € bei Testmarkt GmbH bezahlt."))
        assertEquals(550L to "Backstube Muster", p("Neue Zahlung", "-5,50 EUR an Backstube Muster. Kontostand: 100,00 EUR"))
        assertEquals(123456L to "Radladen", p("Umsatz", "Zahlung über 1.234,56 EUR bei Radladen am 03.03."))
        assertEquals(999L to "Kartenzahlung", p("Bank", "Kartenzahlung: 9,99 €"))
        assertEquals(700L to "Musterkino", p("Musterkino", "€7.00 paid", "PayPal"))
        assertEquals(550L to "Kartenzahlung", p("Umsatz", "Kontostand: 100,00 €. Abbuchung 5,50 €"))
    }

    @Test fun keineAusgaben() {
        listOf("Du hast 20,00 € von Kim erhalten", "Geldeingang: 50,00 EUR", "+15,00 €", "Zahlung über 12,00 € abgelehnt", "Bitte 12,00 € freigeben", "Spare jetzt 10,00 € beim Tarif", "Kontostand: 100,00 €", "Deine TAN für 30,00 €: 123456", "Neue Anmeldung um 12.30 Uhr", "Kim hat dir 5,00 € gesendet")
            .forEach { assertNull(it, p("Info", it)) }
    }

    @Test fun nachrichtVonMacroDroid() {
        assertEquals(PayCheck.Msg("Musterbank", "Kartenzahlung", "12,34 € bei REWE // danke"), PayCheck.split("abc//Musterbank//Kartenzahlung//12,34 € bei REWE // danke", "abc"))
        assertEquals(PayCheck.Msg("", "", ""), PayCheck.split("abc//////", "abc"))
        for (s in listOf("abd//B//T//5,00 €", "abc//B//T", "", "//B//T//x")) assertNull(PayCheck.split(s, "abc"))
        assertNull(PayCheck.split("//B//T//x", ""))
    }

    @Test fun doppelte() {
        val pay = PayCheck.Pay(1234, "A"); val l = PayCheck.add(JSONArray(), pay, "k1", "wallet", 1000)!!
        assertNull(PayCheck.add(l, pay, "k1", "wallet", 5000))
        assertNull(PayCheck.add(l, pay, "k9", "bank", 60_000))
        assertNotNull(PayCheck.add(l, pay, "k2", "wallet", 5000))
        assertNotNull(PayCheck.add(l, pay, "k9", "bank", 3_600_000))
        assertNotNull(PayCheck.add(l, PayCheck.Pay(1235, "A"), "k1", "wallet", 5000))
        assertNotNull(PayCheck.add(l, pay, "k1", "wallet", 180_000)) // derselbe Kaffee noch einmal
        l.getJSONObject(0).put("got", true)
        assertEquals(1, PayCheck.add(l, pay, "k3", "wallet", 90_000_000)!!.length())
    }
}
