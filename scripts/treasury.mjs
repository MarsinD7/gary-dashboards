const terms = ["2", "5", "10", "30"];
const treasuryUrl = "https://home.treasury.gov/resource-center/data-chart-center/interest-rates/daily-treasury-rates.csv/";

function parseYieldCsv(csv) {
  const [header, ...lines] = csv.trim().split(/\r?\n/);
  const fields = header.split(",").map((field) => field.replaceAll('"', "").trim());
  const columns = terms.map((term) => fields.indexOf(term + " Yr"));
  if (fields[0] !== "Date" || columns.includes(-1)) throw new Error("Unexpected Treasury CSV columns");

  return lines.flatMap((line) => {
    const values = line.split(",");
    const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(values[0]);
    if (!match) return [];
    const [, month, day, year] = match;
    const rates = columns.map((column) => {
      const value = values[column]?.trim();
      return value && /^-?\d+(\.\d+)?$/.test(value) ? Number(value) : null;
    });
    return [[year + "-" + month + "-" + day, ...rates]];
  });
}

async function treasuryYear(year) {
  const url = new URL(year + "/all", treasuryUrl);
  url.searchParams.set("type", "daily_treasury_yield_curve");
  url.searchParams.set("field_tdr_date_value", year);
  url.searchParams.set("_format", "csv");
  const response = await fetch(url, { signal: AbortSignal.timeout(4500) });
  if (!response.ok) throw new Error("Treasury CSV unavailable");
  return parseYieldCsv(await response.text());
}

async function fredYields(start) {
  const url = new URL("https://fred.stlouisfed.org/graph/fredgraph.csv");
  const series = terms.map((term) => "DGS" + term);
  url.search = new URLSearchParams({ id: series.join(","), cosd: start });
  const response = await fetch(url, { signal: AbortSignal.timeout(4500) });
  if (!response.ok) throw new Error("FRED CSV unavailable");
  const [header, ...lines] = (await response.text()).trim().split(/\r?\n/);
  if (header !== "observation_date," + series.join(",")) throw new Error("Unexpected FRED CSV columns");
  return lines.map((line) => {
    const [date, ...values] = line.split(",");
    return [date, ...values.map((value) => /^-?\d+(\.\d+)?$/.test(value) ? Number(value) : null)];
  });
}

export async function getYields() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(new Date());
  const calendar = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  const year = Number(calendar.year);
  const monthDay = "-" + calendar.month + "-" + calendar.day;
  const today = year + monthDay;
  const start = (year - 1) + monthDay;
  const results = await Promise.allSettled([treasuryYear(year - 1), treasuryYear(year)]);
  const partial = results.some((result) => result.status === "rejected");

  const withinRange = (rows) => rows
    .filter(([date, ...rates]) => /^\d{4}-\d{2}-\d{2}$/.test(date) && date >= start && date <= today && rates.some(Number.isFinite))
    .sort(([first], [second]) => first.localeCompare(second));
  const treasuryRows = withinRange(results.flatMap((result) => result.status === "fulfilled" ? result.value : []));

  if (partial || !treasuryRows.length) {
    try {
      const rows = withinRange(await fredYields(start));
      const latestTreasuryDate = treasuryRows.at(-1)?.[0] ?? "";
      if (rows.length && rows.at(-1)[0] >= latestTreasuryDate) {
        return Response.json({ rows, partial: false, source: "FRED" });
      }
    } catch {
      // The page keeps its dated snapshot if both sources are unavailable.
    }
  }

  if (!treasuryRows.length) return Response.json({ message: "Treasury data unavailable" }, { status: 503 });
  return Response.json({ rows: treasuryRows, partial, source: "美国财政部" });
}

