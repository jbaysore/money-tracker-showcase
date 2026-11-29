import { NextResponse } from "next/server";
import { getCurrencySettings, setCurrencySettings } from "@/lib/currency-settings";
import { fetchExchangeRate } from "@/lib/exchange-rates";
import { isLoggedInFromRequestHeaders } from "@/lib/session";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!(await isLoggedInFromRequestHeaders())) {
    return NextResponse.json({ ok: false, error: "Not authenticated" }, { status: 401 });
  }
  const formData = await request.formData();
  const currency = String(formData.get("currency") ?? "");
  const locale = String(formData.get("locale") ?? "");
  const baseCurrency = String(formData.get("baseCurrency") ?? "");
  const submittedRate = formData.get("rate");
  const manualRate = String(formData.get("rateSource") ?? "") === "manual";

  let rate: string | number | null = submittedRate == null ? null : String(submittedRate);
  let rateDate: string | null = null;
  let rateSource: "auto" | "manual" = manualRate ? "manual" : "auto";
  let warning: string | null = null;

  // A saved rate belongs to one specific pair. When the pair changes and the
  // user has not pinned a manual rate, fetch the right one rather than carrying
  // the old pair's number over. A failure downgrades to the submitted value and
  // says so instead of blocking the currency change.
  if (!manualRate) {
    const previous = getCurrencySettings();
    const pairChanged =
      currency.trim().toUpperCase() !== previous.currency ||
      baseCurrency.trim().toUpperCase() !== previous.baseCurrency;
    if (pairChanged || rate == null) {
      try {
        const fetched = await fetchExchangeRate(
          baseCurrency.trim().toUpperCase(),
          currency.trim().toUpperCase(),
        );
        rate = fetched.rate;
        rateDate = fetched.date;
      } catch (cause) {
        warning = cause instanceof Error ? cause.message : "Could not fetch a live rate.";
        rateSource = "manual";
        rate = rate ?? previous.rate;
      }
    } else {
      rateDate = previous.rateDate;
      rateSource = previous.rateSource;
    }
  }

  try {
    const settings = setCurrencySettings({
      currency,
      locale,
      baseCurrency,
      rate: rate ?? 1,
      rateDate,
      rateSource,
    });
    return NextResponse.json({ ok: true, settings, warning });
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        error:
          error instanceof Error ? error.message : "Could not save currency settings.",
      },
      { status: 400 },
    );
  }
}
