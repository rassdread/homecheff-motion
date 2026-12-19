import assert from "node:assert/strict";
import test from "node:test";
import { handleLine, reviewPlacedCount, reviewPlannedHeight, reviewReceivedImage, sceneSvg, type Session } from "./studio-2-scene";

const cast = [{ name: "Rasta" }, { name: "CHEFF" }];

function run(lines: string[], people = cast): Session {
  const session: Session = { scene: null, past: [], future: [] };
  for (const line of lines) handleLine(session, line, people);
  return session;
}

test("twenty-five customer lines change the picture only when the layout changes", () => {
  const bakery = run(["Zet drie taarten naast elkaar.", "Laat de bakker alleen de middelste taart vasthouden.", "Maak die taart twee keer zo groot."]);
  assert.equal(reviewPlacedCount(bakery.scene!, "taart").observed, 3);
  const cakes = bakery.scene!.objects.filter((item) => item.objectType === "taart");
  const middle = cakes[1];
  assert.equal(middle.active, true);
  assert.ok(middle.relativeHeight > cakes[0].relativeHeight * 1.8);
  assert.ok(bakery.scene!.objects.some((item) => item.objectId === "person-bakker"));

  const staff = run(["Zet vier medewerkers achter de balie.", "Laat alleen de vrouw links zwaaien."]);
  assert.equal(reviewPlacedCount(staff.scene!, "medewerker").observed, 4);
  const waving = staff.scene!.objects.filter((item) => item.gesture === "zwaaien");
  assert.equal(waving.length, 1);
  assert.equal(waving[0].position.x, Math.min(...staff.scene!.objects.filter((item) => item.role === "character").map((item) => item.position.x)));

  const cars = run(["Zet twee auto's voor mijn garage.", "Haal de achterste auto weg.", "Laat de andere auto precies hetzelfde."]);
  assert.equal(reviewPlacedCount(cars.scene!, "auto").observed, 1);
  assert.equal(cars.scene!.objects.every((item) => item.locked), true);

  const products = run(["Zet vijf producten op tafel.", "Maak alleen het blauwe product groter.", "Zet mijn echte product in een andere ruimte."]);
  assert.equal(reviewPlacedCount(products.scene!, "product").observed, 5);
  const blue = products.scene!.objects.find((item) => item.color === "blauw");
  const other = products.scene!.objects.find((item) => item.role === "object" && item.color !== "blauw");
  assert.ok(blue && other && blue.relativeHeight > other.relativeHeight);
  assert.equal(products.scene!.location, "andere-ruimte");
  assert.notEqual(sceneSvg(products.scene!, false), sceneSvg({ ...products.scene!, location: "tafel" }, false));

  const cook = run(["Zet één kok in de keuken.", "Gebruik dezelfde kok als vorige keer.", "Laat hem dezelfde kleding aanhouden."]);
  assert.equal(cook.scene!.objects.find((item) => item.role === "character")?.continuityId, "kok");
  assert.equal(cook.scene!.objects.find((item) => item.role === "character")?.locked, true);

  const dog = run(["Zet de hond naast het meisje.", "Maak de hond tot ongeveer haar knie."]);
  const animal = dog.scene!.objects.find((item) => item.objectType === "hond");
  assert.equal(animal?.landmark, "knees");
  assert.ok(dog.scene!.objects.some((item) => item.objectId === "person-meisje"));

  const chairs = run(["Zet vier stoelen aan tafel.", "Laat één stoel leeg."]);
  assert.equal(reviewPlacedCount(chairs.scene!, "stoel").observed, 4);
  assert.equal(chairs.scene!.objects.filter((item) => item.objectType === "stoel" && item.occupied === false).length, 1);

  const logo = run(["Zet het logo neer.", "Verplaats alleen het logo."]);
  assert.ok(logo.scene!.objects[0].position.x > 0.5);

  const clip = run(["Zet één kok in de keuken."]);
  clip.scene!.objects.push({ ...clip.scene!.objects[0], objectId: "clip-01", objectType: "haaraccessoire", role: "prop" });
  const removed = handleLine(clip, "Haal dat ding uit zijn haar.", cast);
  assert.equal(removed.visualChange, true);
  assert.equal(removed.scene!.objects.some((item) => item.objectType === "haaraccessoire"), false);

  const moved = run(["Zet het logo neer.", "Verplaats alleen het logo.", "Zet haar terug zoals ze eerst stond."]);
  assert.equal(moved.scene!.objects[0].position.x, 0.5);

  const still = handleLine(run(["Zet drie taarten naast elkaar."]), "Laat de achtergrond hetzelfde.", cast);
  assert.equal(still.visualChange, false);
  assert.equal(still.scene!.backgroundLocked, true);

  const opening = run([
    "Ze zijn nog steeds te klein. Zet vier grote planten naast elkaar en de vijfde iets ervoor. Rasta geeft alleen die ene water. Ze moeten echt ongeveer tot zijn schouders komen. Laat CHEFF er gewoon bij staan.",
    "Maak de planten tot zijn schouders.",
    "Laat hem alleen de voorste water geven.",
    "De andere vier moeten blijven staan.",
    "Maak de achterste iets groter.",
    "Doe toch maar de vorige versie.",
  ]);
  const plants = opening.scene!.objects.filter((item) => item.objectType === "plant");
  assert.equal(plants.length, 5);
  assert.equal(reviewPlacedCount(opening.scene!, "plant").status, "PASS");
  assert.equal(plants.filter((item) => item.depth > 0.08).length, 4);
  assert.equal(plants.filter((item) => item.depth < 0.05).length, 1);
  const front = plants.find((item) => item.active);
  assert.ok(front);
  assert.equal(reviewPlannedHeight(opening.scene!, front!.objectId).status, "PASS");
  assert.equal(opening.scene!.objects.filter((item) => item.objectType === "gieter" && item.interactionTarget === front!.objectId).length, 1);
  assert.equal(reviewReceivedImage({ detector: "color-blob", expected: 5, observed: 5, confidence: "high" }).status, "NOT_CHECKED");
  assert.notEqual(sceneSvg(opening.scene!, false).includes("plant-06"), true);
});
