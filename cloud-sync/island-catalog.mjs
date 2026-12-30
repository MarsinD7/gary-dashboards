// Shared list for game awards and parent-approved collections. No lesson or account data.
const paired = keys => keys.split(" ").flatMap(k => [k+"__lego", k+"__mc"]);
export const albums = {
  builds: paired("rocket dino castle steam-train robot fire-truck ufo submarine volcano pirate-ship treehouse cake penguin shark panda minecart helicopter lighthouse snowman whale balloon"),
  monsters: paired("creeper slime dragon enderman skeleton octopus mech spider yeti ghost golem croc bat boss"),
  cars: "f1-red monster-truck police-interceptor thunder-bolt cyber-drift golden-gt dino-buggy space-rover shark-jet phoenix bullet-express night-panther excavator ice-rally jade-dragon".split(" "),
  gems: "diamond-crystal emerald-block ruby-heart gold-crown amethyst-cluster amber-fossil treasure-chest nether-star sea-pearl moon-sapphire phoenix-plume dragon-egg compass ice-hourglass star-wand".split(" "),
};

function requireValid(value) {
  if (!value) throw Object.assign(new Error("Invalid flashcard data"), { status: 400 });
}

export function mergeAlbum(previous, incoming) {
  requireValid(incoming && typeof incoming === "object" && !Array.isArray(incoming));
  const result = {};
  for (const [wing, allowed] of Object.entries(albums)) {
    const cards = incoming[wing] ?? {};
    requireValid(typeof cards === "object" && !Array.isArray(cards));
    const saved = result[wing] = {...previous?.[wing]};
    for (const [id, date] of Object.entries(cards)) {
      requireValid(allowed.includes(id) && typeof date === "string" &&
        (!date || /^(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(date)));
      if (!saved[id]) saved[id] = date;
    }
  }
  return result;
}
