/** Browser-safe cues shared by the draft intent and the server music planner. */
export function requestsMusicRemoval(text: string): boolean {
  return /\b(?:zonder|geen|without|no)\s+(?:achtergrond[- ]?|background\s+)?(?:muziek|music|soundtrack)\b|\b(?:muziek|music|soundtrack)\s+(?:eraf|eruit|weg|weglaten|laten vervallen|uitschakelen|off)\b|\b(?:verwijder|schrap|laat weg|remove|drop|omit|mute)\s+(?:(?:de|alle|the|all|any)\s+)?(?:achtergrond[- ]?|background\s+)?(?:muziek|music|soundtrack)\b|\b(?:laat|haal)\s+(?:de\s+)?(?:achtergrond)?muziek\s+(?:toch\s+)?(?:weg|eraf|eruit)\b/i.test(text);
}

export function requestsElectronicMusic(text: string): boolean {
  return /\b(?:elektronisch(?:e)?|electronic)\b[^.!?\n]{0,40}\b(?:muziek|music|soundtrack|beat)\b|\b(?:muziek|music|soundtrack)\b[^.!?\n]{0,24}\b(?:elektronisch(?:e)?|electronic)\b/i.test(text)
    && !requestsMusicRemoval(text);
}

export function requestsFittingMusic(text: string): boolean {
  return /\b(?:voeg|add)\b[^.!?\n]{0,45}\b(?:muziek|music)\b|\b(?:passende|fitting|suitable)\s+(?:achtergrond)?(?:muziek|music)\b/i.test(text);
}
