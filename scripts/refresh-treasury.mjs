import { readFile, writeFile } from "node:fs/promises";
import { getYields } from "./treasury.mjs";

const file = new URL("../site/markets/treasury-yields.json", import.meta.url);
const existing = JSON.parse(await readFile(file, "utf8"));
try {
  const response = await getYields();
  if (!response.ok) throw Error("No fresh Treasury yield data");
  const incoming = await response.json();
  const last = incoming.rows.at(-1)?.[0];
  if (!last || last < existing.rows.at(-1)[0]) throw Error("Source returned older observations");
  await writeFile(file, JSON.stringify(incoming) + "\n");
  console.log("Latest Treasury observation: " + last);
} catch (error) {
  console.warn("Keeping last verified snapshot: " + error.message);
}
