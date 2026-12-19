/**
 * Clothing, hair and exclusions from an ordinary sentence.
 * A one-off look does not replace the saved default.
 * A lasting wish is only remembered after the customer agrees.
 */

export type AppearancePlan = {
  summary: string;
  episodeLook: string | null;
  hair: string | null;
  acting: string | null;
  excluded: string[];
  keepIdentity: boolean;
  othersUnchanged: boolean;
  namedLook: { action: "save" | "use" | "restore"; name: string } | null;
  onePlate: boolean;
  characterName: string | null;
  kept: string[];
  questions: string[];
};

function hairNote(text: string): string {
  const bits = ["lang", "golvend", "bruin", "highlights", "blond", "fade", "strakker"].filter((word) => text.includes(word));
  return bits.length ? `${bits.join(", ")}, gezicht blijft` : "deze presentatie, gezicht blijft";
}

function garment(text: string): string[] {
  const found: string[] = [];
  if (/(lichte|licht |crème|creme|gebroken wit)/.test(text) && /polo/.test(text)) found.push("lichte polo");
  else if (/polo/.test(text)) found.push("polo");
  if (/(hoodie|trui|t-shirt|shirt)/.test(text)) found.push(text.match(/hoodie|trui|t-shirt|shirt/)?.[0] ?? "bovenstuk");
  const shirt = text.match(/([a-z]+)\s+overhemd/);
  if (shirt && !["een", "het", "mijn", "jouw"].includes(shirt[1])) found.push(`${shirt[1]} overhemd`);
  else if (/overhemd/.test(text)) found.push("overhemd");
  const dress = text.match(/([a-z]+)\s+jurk/);
  if (dress && !["een", "de", "haar", "mijn"].includes(dress[1])) found.push(`${dress[1]} jurk`);
  else if (/jurk/.test(text)) found.push("jurk");
  if (/donkerblauw/.test(text) && /(broek|chino|jeans)/.test(text)) found.push("donkerblauwe broek");
  else if (/donkere broek/.test(text)) found.push("donkere broek");
  else if (/(broek|chino|jeans)/.test(text)) found.push("broek");
  if (/witte? (leren )?sneakers|witte schoenen/.test(text)) found.push("witte sneakers");
  else if (/zwarte schoenen/.test(text)) found.push("zwarte schoenen");
  else if (/hakken|laarsjes/.test(text) && !/(hoor|dichterbij|geluid|nader|klak)/.test(text)) found.push("hakken");
  if (/blouse/.test(text)) found.push(/lila|paars/.test(text) ? "lila blouse" : "blouse");
  return found;
}

export function planAppearance(message: string): AppearancePlan | null {
  const text = message.toLocaleLowerCase("nl").replace(/donker blauw/g, "donkerblauw").replace(/sneackers|snickers/g, "sneakers");
  const save = text.match(/bewaar (?:deze |mijn )?outfit als ([^.]+)/);
  const use = text.match(/gebruik (?:de outfit |outfit )?(?:van )?([a-z0-9][^.]{1,32}) voor/);
  const restore = /(outfit van vorige keer|vorige outfit was beter|oorspronkelijke kapsel|weer de outfit)/.test(text);
  const clothes = garment(text);
  const hair = /(haar|kapsel|coupe|fade)/.test(text);
  const never = /(nooit|meestal|voortaan|altijd)/.test(text);
  const once = /(deze keer|alleen vandaag|alleen deze|deze aflevering)/.test(text);
  const keepGarment = /(moet wel|blijft zo)/.test(text);
  const keptMatch = text.match(/([a-z]+)\s+mag blijven/);
  const kept = keptMatch && !["het", "dat", "dit", "zo"].includes(keptMatch[1]) ? [keptMatch[1]] : [];
  const named = text.match(/\bdie\s+([a-z]{3,24})\b(?!-)/);
  const skipName = new Set(["vorige", "keer", "outfit", "aflevering", "video", "muziek", "tekst", "pose", "houding"]);
  const characterName = named && !skipName.has(named[1]) ? named[1] : null;
  const watch = /horloge/.test(text) && /geen/.test(text);
  const identity = /(zelfde gezicht|hetzelfde gezicht)/.test(text);
  const others = /(de anderen|de andere personages)/.test(text) && /(hetzelfde|zoals ze zijn|gewoon)/.test(text);
  const posture = /(baas-uitstraling|uitstraling|zelfverzekerder overkomen)/.test(text) && !/(armen over elkaar|nee schud)/.test(text);
  if (!save && !use && !restore && clothes.length === 0 && !hair && !watch && !identity && !others && !posture && kept.length === 0 && !characterName) return null;
  const questions: string[] = [];
  const lasting: string[] = [];
  if (watch && never) lasting.push("geen horloge");
  if (/(meestal)/.test(text) && /(polo|t-shirt|trui|hoodie)/.test(text)) lasting.push("meestal een polo, T-shirt, trui of hoodie");
  if (lasting.length > 0) {
    questions.push(`Ik onthoud ${lasting.join(" en ")} pas nadat je het bevestigt. Dat geldt alleen voor dit personage.`);
  }
  const namedLook = save
    ? { action: "save" as const, name: save[1].trim() }
    : use
      ? { action: "use" as const, name: use[1].trim() }
      : restore
        ? { action: "restore" as const, name: "vorige" }
        : null;
  const episodeLook = keepGarment ? null : once || clothes.length > 0 ? clothes.join(", ") : null;
  const summary = [
    characterName ? `Dit geldt voor ${characterName}. Het bestaande personage blijft, er komt geen tweede. De stem en de bestaande stijl blijven. De andere personages blijven.` : "De bestaande stijl blijft. Een cartoon wordt geen foto en een echte persoon wordt geen cartoon.",
    keepGarment ? "Het genoemde kledingstuk blijft. Er komt geen nieuwe outfit." : "",
    kept.length ? `Dit blijft: ${kept.join(", ")}.` : "",
    episodeLook ? `Alleen deze aflevering: ${episodeLook}. De oorspronkelijke look blijft in de bibliotheek.` : "",
    hair ? `Het kapsel voor deze presentatie: ${hairNote(text)}. Het gezicht blijft hetzelfde.` : "",
    watch ? "Geen horloge en geen extra sieraden in dit beeld." : "",
    posture ? "De uitstraling voor deze aflevering is verzorgd, ontspannen en zelfverzekerd." : "",
    identity ? "Het gezicht, de bouw en de leeftijd blijven." : "",
    others ? "De andere personages blijven zoals ze zijn." : "",
    namedLook?.action === "save" ? `De look wordt bewaard als “${namedLook.name}”, niet als vervanging van de oorspronkelijke look.` : "",
    namedLook?.action === "use" ? `De bewaarde look “${namedLook.name}” wordt hergebruikt. Alleen wat je nu anders vraagt, verandert.` : "",
    namedLook?.action === "restore" ? "De vorige goedgekeurde look wordt weer gekozen. De nieuwere look blijft bewaard." : "",
    (clothes.length > 0 && !keepGarment) || hair ? "Kleding, kapsel en een gesloten mond gaan samen in één nieuwe plaat als die er nog niet is. Alleen de genoemde kleding gaat mee. Er is niets besteld." : "",
    questions[0] ?? "",
  ].filter(Boolean).join(" ");
  return {
    summary,
    episodeLook: episodeLook || null,
    hair: hair ? hairNote(text) : null,
    acting: posture ? "verzorgd en zelfverzekerd" : null,
    excluded: watch ? ["horloge", "sieraden"] : [],
    keepIdentity: identity || hair,
    othersUnchanged: others,
    namedLook,
    onePlate: (clothes.length > 0 && !keepGarment) || hair,
    characterName,
    kept,
    questions,
  };
}
