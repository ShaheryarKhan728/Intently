// Nook's search box takes English, German, French and Spanish.
// The live Intently service reads every language with a multilingual model. This in-browser demo carries the
// small English model only, so it first rewrites a German, French or Spanish query into the English words the
// catalogue uses, and shows the person what it read.

const P = (s) => s.split("|");
// [words in that language, the English words they become]
const DICT = {
  de: [
    // phrases first; they are matched before single words
    ["kleine wohnung|kleinen wohnung|kleine wohnungen", "small apartment"], ["einzimmerwohnung|1-zimmer-wohnung", "studio flat small apartment"],
    ["zum lesen|leseecke|zum schmökern", "reading corner"], ["für gäste", "for guests"], ["für kinder", "for kids"],
    ["höhenverstellbarer schreibtisch|stehschreibtisch|steh-schreibtisch", "standing desk"], ["pflegeleicht|leicht zu reinigen|abwaschbar", "easy to clean"],
    ["für 4 personen|für vier personen|für 4", "for four"], ["für 6 personen|für sechs personen|für 6", "for six"], ["für 2 personen|für zwei|für 2", "for two"],
    ["home office|homeoffice|arbeitszimmer|von zu hause arbeiten", "home office working from home"],
    ["schlafsofa|schlafcouch|bettsofa", "sofa bed"], ["ecksofa|eckcouch|wohnlandschaft", "corner sofa"], ["lesesessel", "reading armchair"],
    ["esszimmerstuhl|esszimmerstühle|küchenstuhl", "dining chair"], ["bürostuhl|schreibtischstuhl", "office chair"], ["barhocker|tresenhocker", "counter stool"],
    ["esstisch|küchentisch|esszimmertisch", "dining table"], ["couchtisch|wohnzimmertisch|sofatisch", "coffee table"], ["beistelltisch|beistelltische", "side table"],
    ["schreibtisch", "desk"], ["doppelbett", "double bed"], ["kinderbett|einzelbett", "kids single bed"], ["nachttisch|nachtschrank|nachtkästchen", "bedside table"],
    ["bücherregal|bücherschrank", "bookshelf"], ["wandregal", "wall shelf"], ["regal", "shelf"], ["sideboard|kommode|anrichte|lowboard", "sideboard"],
    ["stehlampe|stehleuchte", "floor lamp"], ["tischlampe|tischleuchte|nachttischlampe", "table lamp"], ["schreibtischlampe|schreibtischleuchte", "desk lamp"],
    ["hängelampe|pendelleuchte|deckenlampe", "pendant lamp"], ["sitzbank|garderobenbank", "bench"], ["sitzhocker|sitzpouf", "ottoman"],
    ["blumentopf|übertopf", "planter pot"], ["wohnzimmer", "living room"], ["schlafzimmer", "bedroom"], ["kinderzimmer", "kids room"],
    ["esszimmer", "dining room"], ["küche", "kitchen"], ["flur|diele|eingangsbereich", "hallway"], ["balkon", "balcony"], ["garten|terrasse", "garden"],
    ["wohnung", "apartment"], ["sofa|couch|sofas", "sofa"], ["sessel", "armchair"], ["stuhl|stühle", "chair"], ["hocker", "stool"], ["tisch", "table"],
    ["bett|betten", "bed"], ["lampe|leuchte|licht", "lamp light"], ["teppich", "rug"], ["spiegel", "mirror"], ["pflanze|pflanzen", "plant"], ["bank", "bench"],
    ["klein|kleine|kleiner|kleines|kleinen", "small"], ["groß|große|großer|großes|grosse|gross", "large"], ["gemütlich|gemütliche|gemütlichen|gemütlicher|gemütliches|kuschelig", "cozy"],
    ["weich|weiche|weichen", "soft"], ["warm|warme|warmes", "warm"], ["günstig|billig|preiswert", ""], ["bequem|bequeme|bequemen", "comfortable"],
    ["waschbar", "washable"], ["haustier|haustiere|hund|hunde|katze|katzen", "pet dogs cats"], ["familie", "family"], ["kinder", "kids"], ["gäste", "guests"],
    ["rund|runde|runder|rundes", "round"], ["hoch|hohe|hoher", "tall"], ["niedrig|niedrige|flach", "low"], ["stauraum|aufbewahrung|mit schubladen", "storage"],
    ["klappbar|klappbare|zusammenklappbar", "folding"], ["ausziehbar|ausziehbarer", "extendable"], ["dimmbar", "dimmable"], ["draußen|outdoor", "outdoor"],
    ["holz", "wood"], ["eiche", "oak"], ["nussbaum", "walnut"], ["samt", "velvet"], ["leinen", "linen"], ["leder", "leather"], ["marmor", "marble"], ["wolle", "wool"], ["metall|stahl", "steel"],
    ["grau|graue|grauer|graues", "grey"], ["grün|grüne|grüner|grünes", "green"], ["blau|blaue|blauer|blaues", "blue"], ["rot|rote|roter", "red"],
    ["schwarz|schwarze|schwarzer|schwarzes", "black"], ["weiß|weiße|weißer|weißes|weiss|weisse", "white"], ["braun|braune|brauner", "brown"], ["rosa", "pink"], ["gelb|gelbe", "yellow"],
    ["für", "for"], ["mit", "with"], ["ohne", "without"], ["und", "and"], ["unter|unterhalb", "under"], ["bis|höchstens|maximal", "up to"], ["über|ab", "over"],
    ["ein|eine|einen|einem|einer|der|die|das|den|dem|des|zum|zur|im|in|am|meine|mein|meinen|etwas|was|ich|suche|brauche", ""],
  ],
  fr: [
    ["petit appartement|petits appartements|petit logement", "small apartment"], ["studio", "studio flat small apartment"], ["coin lecture|pour lire|pour la lecture", "reading corner"],
    ["pour les invités|pour invités", "for guests"], ["pour enfants|pour les enfants|enfant|enfants", "kids"], ["bureau assis debout|bureau assis-debout|bureau réglable", "standing desk"],
    ["facile à nettoyer|facile à entretenir|lavable", "easy to clean washable"], ["pour 4 personnes|pour quatre|pour 4", "for four"], ["pour 6 personnes|pour six|pour 6", "for six"], ["pour 2|pour deux", "for two"],
    ["télétravail|travail à domicile|bureau à domicile", "home office working from home"],
    ["canapé-lit|canapé lit|clic-clac|convertible", "sofa bed"], ["canapé d'angle|canapé d’angle|canapé angle", "corner sofa"], ["fauteuil de lecture", "reading armchair"],
    ["chaise de salle à manger|chaises de salle à manger|chaise de cuisine", "dining chair"], ["chaise de bureau|fauteuil de bureau", "office chair"], ["tabouret de bar", "counter stool"],
    ["table à manger|table de salle à manger|table de cuisine", "dining table"], ["table basse", "coffee table"], ["table d'appoint|tables gigognes|bout de canapé", "side table"],
    ["lit double|lit deux places", "double bed"], ["lit simple|lit enfant|lit une place", "kids single bed"], ["table de chevet|table de nuit", "bedside table"],
    ["bibliothèque", "bookshelf"], ["étagère murale", "wall shelf"], ["étagère|étagères", "shelf"], ["buffet|enfilade|commode", "sideboard"],
    ["lampadaire", "floor lamp"], ["lampe de chevet|lampe de table|lampe à poser", "table lamp"], ["lampe de bureau", "desk lamp"], ["suspension|lustre", "pendant lamp"],
    ["salle à manger", "dining room"], ["chambre d'enfant|chambre d’enfant", "kids room"], ["salon|séjour", "living room"], ["chambre", "bedroom"], ["cuisine", "kitchen"],
    ["entrée|couloir", "hallway"], ["balcon", "balcony"], ["jardin|terrasse", "garden"], ["appartement|logement", "apartment"],
    ["canapé|canapés|sofa", "sofa"], ["fauteuil|fauteuils", "armchair"], ["chaise|chaises", "chair"], ["tabouret", "stool"], ["bureau", "desk"], ["table", "table"],
    ["lit|lits", "bed"], ["lampe|lumière|luminaire", "lamp light"], ["tapis", "rug"], ["miroir", "mirror"], ["plante|plantes", "plant"], ["pot|cache-pot", "planter pot"], ["banc", "bench"], ["pouf", "ottoman"],
    ["petit|petite|petits|petites", "small"], ["grand|grande|grands|grandes", "large"], ["cosy|cocooning|douillet|douillette|confortable", "cozy comfortable"],
    ["doux|douce", "soft"], ["chaud|chaude|chaleureux|chaleureuse", "warm"], ["pas cher|bon marché", ""],
    ["animaux|chien|chiens|chat|chats", "pet dogs cats"], ["famille", "family"], ["invités", "guests"],
    ["rond|ronde", "round"], ["haut|haute", "tall"], ["bas|basse", "low"], ["rangement|avec tiroirs", "storage"], ["pliable|pliant|pliante", "folding"],
    ["extensible", "extendable"], ["dimmable|variateur", "dimmable"], ["extérieur", "outdoor"],
    ["bois", "wood"], ["chêne", "oak"], ["noyer", "walnut"], ["velours", "velvet"], ["lin", "linen"], ["cuir", "leather"], ["marbre", "marble"], ["rotin|osier", "rattan"], ["laine", "wool"], ["métal|acier", "steel"],
    ["gris|grise", "grey"], ["vert|verte|verts", "green"], ["bleu|bleue", "blue"], ["rouge", "red"], ["noir|noire", "black"], ["blanc|blanche", "white"], ["marron", "brown"], ["rose", "pink"], ["jaune", "yellow"],
    ["moins de|en dessous de|sous", "under"], ["jusqu'à|jusqu’à|max", "up to"], ["plus de", "over"], ["pour", "for"], ["avec", "with"], ["sans", "without"], ["et", "and"],
    ["un|une|le|la|les|l'|l’|des|du|de|d'|d’|au|aux|en|mon|ma|mes|je|cherche|veux|un peu|qui|est|pas", ""],
  ],
  es: [
    ["piso pequeño|apartamento pequeño|piso chico|depa pequeño", "small apartment"], ["estudio", "studio flat small apartment"], ["para leer|rincón de lectura|para lectura", "reading corner"],
    ["para invitados", "for guests"], ["para niños|infantil", "kids"], ["escritorio elevable|escritorio de pie|escritorio regulable", "standing desk"],
    ["fácil de limpiar|lavable", "easy to clean washable"], ["para 4 personas|para cuatro|para 4", "for four"], ["para 6 personas|para seis|para 6", "for six"], ["para 2|para dos", "for two"],
    ["teletrabajo|trabajar desde casa|oficina en casa", "home office working from home"],
    ["sofá cama", "sofa bed"], ["sofá esquinero|sofá rinconera|sofá en l|rinconera", "corner sofa"], ["sillón de lectura|butaca de lectura", "reading armchair"],
    ["silla de comedor|sillas de comedor|silla de cocina", "dining chair"], ["silla de oficina|silla de escritorio", "office chair"], ["taburete alto|taburete de bar", "counter stool"],
    ["mesa de comedor|mesa comedor|mesa de cocina", "dining table"], ["mesa de centro|mesa baja|mesita de centro", "coffee table"], ["mesa auxiliar|mesas nido", "side table"],
    ["cama doble|cama de matrimonio", "double bed"], ["cama individual|cama infantil", "kids single bed"], ["mesita de noche|mesilla de noche|mesita", "bedside table"],
    ["estantería|librería|librero", "bookshelf"], ["estante de pared", "wall shelf"], ["estante|estantes", "shelf"], ["aparador|cómoda|mueble tv", "sideboard"],
    ["lámpara de pie", "floor lamp"], ["lámpara de mesa|lámpara de mesita", "table lamp"], ["flexo|lámpara de escritorio", "desk lamp"], ["lámpara colgante|lámpara de techo", "pendant lamp"],
    ["sala de estar|salón", "living room"], ["dormitorio|habitación|recámara", "bedroom"], ["habitación infantil|cuarto de niños", "kids room"], ["comedor", "dining room"], ["cocina", "kitchen"],
    ["recibidor|pasillo|entrada", "hallway"], ["balcón", "balcony"], ["jardín|terraza", "garden"], ["piso|apartamento|departamento", "apartment"],
    ["sofá|sofás|sofa", "sofa"], ["sillón|butaca|sillones", "armchair"], ["silla|sillas", "chair"], ["taburete", "stool"], ["escritorio", "desk"], ["mesa", "table"],
    ["cama|camas", "bed"], ["lámpara|luz", "lamp light"], ["alfombra", "rug"], ["espejo", "mirror"], ["planta|plantas", "plant"], ["maceta", "planter pot"], ["banco|banqueta", "bench"], ["puf", "ottoman"],
    ["pequeño|pequeña|pequeños|pequeñas|chico|chica", "small"], ["grande|grandes", "large"], ["acogedor|acogedora|cómodo|cómoda", "cozy comfortable"],
    ["suave", "soft"], ["cálido|cálida", "warm"], ["barato|barata|económico", ""], ["mascotas|perro|perros|gato|gatos", "pet dogs cats"], ["familia", "family"], ["invitados", "guests"],
    ["redondo|redonda", "round"], ["alto|alta", "tall"], ["bajo|baja", "low"], ["almacenaje|almacenamiento|con cajones", "storage"], ["plegable", "folding"],
    ["extensible", "extendable"], ["regulable", "dimmable"], ["exterior", "outdoor"],
    ["madera", "wood"], ["roble", "oak"], ["nogal", "walnut"], ["terciopelo", "velvet"], ["lino", "linen"], ["cuero|piel", "leather"], ["mármol", "marble"], ["ratán|mimbre", "rattan"], ["lana", "wool"], ["metal|acero", "steel"],
    ["gris", "grey"], ["verde|verdes", "green"], ["azul|azules", "blue"], ["rojo|roja", "red"], ["negro|negra", "black"], ["blanco|blanca", "white"], ["marrón|café", "brown"], ["rosa", "pink"], ["amarillo|amarilla", "yellow"],
    ["por menos de|menos de|por debajo de", "under"], ["hasta|máximo", "up to"], ["más de", "over"], ["para", "for"], ["con", "with"], ["sin", "without"], ["y", "and"],
    ["un|una|unos|unas|el|la|los|las|del|al|de|mi|mis|busco|quiero|necesito|algo|que", ""],
  ],
};
// words that only one language uses, so a query in that language is recognised even when it is mostly nouns
const MARK = {
  de: P("für|mit|und|unter|wohnung|klein|kleine|gemütlich|ein|eine|der|die|das|zimmer|lampe|tisch|stuhl|bett|teppich|sessel|regal|schreibtisch|ich|suche|ß|ü|ö|ä"),
  fr: P("pour|avec|petit|petite|canapé|chaise|lit|lampe|tapis|moins|appartement|salon|chambre|une|le|la|les|je|cherche|é|è|ê|ç|à"),
  es: P("escritorio|estantería|lámpara|para|con|pequeño|sofá|silla|cama|lámpara|alfombra|menos|piso|mesa|salón|una|el|los|las|busco|quiero|ñ|á|í|ó|ú"),
};
export const LANG_NAME = { en: "English", de: "Deutsch", fr: "Français", es: "Español" };

const norm = (s) => s.toLowerCase().replace(/[’]/g, "'").replace(/\s+/g, " ").trim();
const reEsc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const TABLES = Object.fromEntries(Object.entries(DICT).map(([lang, rows]) => {
  const pairs = rows.flatMap(([from, to]) => P(from).map((f) => [norm(f), to]));
  pairs.sort((a, b) => b[0].length - a[0].length); // longest first, so phrases win over their words
  return [lang, pairs];
}));

function detect(q) {
  const words = q.match(/[\p{L}']+/gu) || [];
  let best = "en", top = 0;
  for (const [lang, marks] of Object.entries(MARK)) {
    let n = 0;
    for (const m of marks) n += m.length === 1 ? (q.includes(m) ? 1 : 0) : words.includes(m) ? 1 : 0;
    if (n > top) { top = n; best = lang; }
  }
  // one sign is enough when the query has none of the little English words around it
  const english = words.some((w) => ["for", "with", "a", "the", "under", "and", "to", "my", "in", "on", "of", "something", "i"].includes(w));
  return top >= 2 || (top === 1 && !english) ? best : "en";
}

// a bare "€500" reads as a budget
const budget = (t) => (/€\d/.test(t) && !/\b(under|up to|upto|over|between|from|below|less than|max|above|more than)\s+€/.test(t) ? t.replace(/(^|\s)€(?=\d)/, "$1under €") : t);

// Returns the English query the engine should read, the language it came in and the words that changed.
export function translate(query) {
  const raw = norm(query || "");
  // a euro or dollar sign after a number goes in front of it, the way the price reader expects
  let q = raw.replace(/(\d[\d.,]*)\s*(?:€|eur|euros|euro)(?![\p{L}])/gu, (_, n) => "€" + n.replace(/\.(?=\d{3}\b)/g, "")).replace(/(\d[\d.,]*)\s*\$/g, "$$$1");
  const lang = detect(raw);
  if (lang === "en") return { text: budget(q.replace(/\bcouch(es)?\b/g, "sofa")), lang, changed: false };
  const pairs = TABLES[lang];
  const out = [];
  let i = 0;
  // walk the query left to right, taking the longest phrase that starts at each word
  const tokens = q.split(" ");
  while (i < tokens.length) {
    let hit = null;
    for (const [from, to] of pairs) {
      const n = from.split(" ").length;
      const chunk = tokens.slice(i, i + n).join(" ");
      if (chunk === from || chunk.replace(/[,.;!?]+$/, "") === from) { hit = [n, to]; break; }
      // elided articles: l'appartement, d'angle
      if (n === 1 && /^[ld]'/.test(tokens[i]) && tokens[i].slice(2) === from) { hit = [1, to]; break; }
    }
    if (hit) { if (hit[1]) out.push(hit[1]); i += hit[0]; }
    else { out.push(tokens[i]); i++; }
  }
  let text = out.join(" ").replace(/\s+/g, " ").trim();
  text = budget(text);
  return { text, lang, changed: text !== raw };
}
void reEsc;
