// Verse of the day: a calendar leaf. A brick strip holds the date, the leaf holds today's King James verse and its reference.
// The same verse for everyone on the same date (as the web page). A long verse is shown in parts, with a button to turn them.
const FULL = { maxWidth: "infinity", maxHeight: "infinity" };
const DAY = 86400000;
const dayAt = (year, month, day) => Date.UTC(year, month - 1, day) / DAY;
const FORMATS = new Map(), formatOf = (locale, options) => { const key = locale + JSON.stringify(options); if (!FORMATS.has(key)) FORMATS.set(key, new Intl.DateTimeFormat(locale, options)); return FORMATS.get(key); };
const dayOf = (when, zone) => {
  if (typeof when === "string" && /^\d{4}-\d{2}-\d{2}([T ][\d:.]+)?$/.test(when)) return dayAt(+when.slice(0, 4), +when.slice(5, 7), +when.slice(8, 10));
  if (typeof when === "number" && Math.abs(when) < 1e7) return when;
  const date = new Date(typeof when === "number" && when >= 1e9 && when < 4e9 ? when * 1000 : when ?? NaN), p = {};
  if (isNaN(date)) return NaN;
  for (const { type, value } of formatOf("en-US", { timeZone: zone, year: "numeric", month: "numeric", day: "numeric" }).formatToParts(date)) p[type] = +value;
  return dayAt(p.year, p.month, p.day);
};
const partsOf = day => { const d = new Date(day * DAY); return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, n: d.getUTCDate(), weekday: d.getUTCDay() }; };
const sayDay = (day, locale, options = { weekday: "short", month: "short", day: "numeric" }) => formatOf(locale, { ...options, timeZone: "UTC" }).format(new Date(day * DAY));
const daysFrom = (first, n) => Array.from({ length: n }, (_, i) => first + i);
const weekOf = (day, firstWeekday = 0) => daysFrom(day - (partsOf(day).weekday - firstWeekday + 7) % 7, 7);
const midnights = (now, n = 3) => Array.from({ length: n }, (_, i) => { const d = new Date(now); return { at: new Date(d.getFullYear(), d.getMonth(), d.getDate() + i + 1).getTime() + 1000, state: {} }; });

const V = [
  ["Psalm 118:24", "This is the day which the LORD hath made; we will rejoice and be glad in it."],
  ["Lamentations 3:22–23", "It is of the LORD's mercies that we are not consumed, because his compassions fail not. They are new every morning: great is thy faithfulness."],
  ["Isaiah 40:31", "But they that wait upon the LORD shall renew their strength; they shall mount up with wings as eagles; they shall run, and not be weary; and they shall walk, and not faint."],
  ["Proverbs 3:5–6", "Trust in the LORD with all thine heart; and lean not unto thine own understanding. In all thy ways acknowledge him, and he shall direct thy paths."],
  ["Philippians 4:13", "I can do all things through Christ which strengtheneth me."],
  ["John 3:16", "For God so loved the world, that he gave his only begotten Son, that whosoever believeth in him should not perish, but have everlasting life."],
  ["Psalm 23:1", "The LORD is my shepherd; I shall not want."],
  ["Joshua 1:9", "Have not I commanded thee? Be strong and of a good courage; be not afraid, neither be thou dismayed: for the LORD thy God is with thee whithersoever thou goest."],
  ["Romans 8:28", "And we know that all things work together for good to them that love God, to them who are the called according to his purpose."],
  ["Matthew 11:28", "Come unto me, all ye that labour and are heavy laden, and I will give you rest."],
  ["Psalm 46:10", "Be still, and know that I am God: I will be exalted among the heathen, I will be exalted in the earth."],
  ["Isaiah 41:10", "Fear thou not; for I am with thee: be not dismayed; for I am thy God: I will strengthen thee; yea, I will help thee; yea, I will uphold thee with the right hand of my righteousness."],
  ["Jeremiah 29:11", "For I know the thoughts that I think toward you, saith the LORD, thoughts of peace, and not of evil, to give you an expected end."],
  ["Psalm 119:105", "Thy word is a lamp unto my feet, and a light unto my path."],
  ["2 Timothy 1:7", "For God hath not given us the spirit of fear; but of power, and of love, and of a sound mind."],
  ["Philippians 4:6–7", "Be careful for nothing; but in every thing by prayer and supplication with thanksgiving let your requests be made known unto God. And the peace of God, which passeth all understanding, shall keep your hearts and minds through Christ Jesus."],
  ["Psalm 27:1", "The LORD is my light and my salvation; whom shall I fear? the LORD is the strength of my life; of whom shall I be afraid?"],
  ["Micah 6:8", "He hath shewed thee, O man, what is good; and what doth the LORD require of thee, but to do justly, and to love mercy, and to walk humbly with thy God?"],
  ["1 Corinthians 13:13", "And now abideth faith, hope, charity, these three; but the greatest of these is charity."],
  ["Galatians 6:9", "And let us not be weary in well doing: for in due season we shall reap, if we faint not."],
  ["Hebrews 11:1", "Now faith is the substance of things hoped for, the evidence of things not seen."],
  ["James 1:5", "If any of you lack wisdom, let him ask of God, that giveth to all men liberally, and upbraideth not; and it shall be given him."],
  ["1 Peter 5:7", "Casting all your care upon him; for he careth for you."],
  ["Psalm 34:8", "O taste and see that the LORD is good: blessed is the man that trusteth in him."],
  ["Proverbs 16:3", "Commit thy works unto the LORD, and thy thoughts shall be established."],
  ["Isaiah 26:3", "Thou wilt keep him in perfect peace, whose mind is stayed on thee: because he trusteth in thee."],
  ["John 14:27", "Peace I leave with you, my peace I give unto you: not as the world giveth, give I unto you. Let not your heart be troubled, neither let it be afraid."],
  ["Matthew 5:16", "Let your light so shine before men, that they may see your good works, and glorify your Father which is in heaven."],
  ["Romans 12:12", "Rejoicing in hope; patient in tribulation; continuing instant in prayer."],
  ["Psalm 37:4", "Delight thyself also in the LORD; and he shall give thee the desires of thine heart."],
  ["Ephesians 2:8", "For by grace are ye saved through faith; and that not of yourselves: it is the gift of God."],
  ["Colossians 3:23", "And whatsoever ye do, do it heartily, as to the Lord, and not unto men."],
  ["Zephaniah 3:17", "The LORD thy God in the midst of thee is mighty; he will save, he will rejoice over thee with joy; he will rest in his love, he will joy over thee with singing."],
  ["Psalm 121:1–2", "I will lift up mine eyes unto the hills, from whence cometh my help. My help cometh from the LORD, which made heaven and earth."],
  ["Romans 15:13", "Now the God of hope fill you with all joy and peace in believing, that ye may abound in hope, through the power of the Holy Ghost."],
  ["Matthew 6:34", "Take therefore no thought for the morrow: for the morrow shall take thought for the things of itself. Sufficient unto the day is the evil thereof."],
  ["Psalm 55:22", "Cast thy burden upon the LORD, and he shall sustain thee: he shall never suffer the righteous to be moved."],
  ["Nahum 1:7", "The LORD is good, a strong hold in the day of trouble; and he knoweth them that trust in him."],
  ["2 Corinthians 5:7", "For we walk by faith, not by sight."],
  ["Luke 1:37", "For with God nothing shall be impossible."],
  ["Isaiah 9:6", "For unto us a child is born, unto us a son is given: and the government shall be upon his shoulder: and his name shall be called Wonderful, Counsellor, The mighty God, The everlasting Father, The Prince of Peace."],
  ["Luke 2:10–11", "Fear not: for, behold, I bring you good tidings of great joy, which shall be to all people. For unto you is born this day in the city of David a Saviour, which is Christ the Lord."],
  ["Psalm 136:1", "O give thanks unto the LORD; for he is good: for his mercy endureth for ever."],
  ["Deuteronomy 31:6", "Be strong and of a good courage, fear not, nor be afraid of them: for the LORD thy God, he it is that doth go with thee; he will not fail thee, nor forsake thee."],
  ["Psalm 16:11", "Thou wilt shew me the path of life: in thy presence is fulness of joy; at thy right hand there are pleasures for evermore."],
];
const verseOf = day => V[((day * 7) % V.length + V.length) % V.length];

// dark mode only. Dawn sky: a night-blue sky that warms toward the bottom, where a low sun rises
const SKY = { linear: ["#070D24", "#131C40", "#2A2242"], from: "top", to: "bottom" };
const SUN = { linear: ["#E8B65A", "#D9683A"], from: "top", to: "bottom" };
const INK = "#F5EDE3", GRAY = "#F5EDE3B3", REF = "#E8B65A";
const ARC = { small: 14, medium: 14, large: 36, extraLarge: 40, extraWide: 36 };

// each family's verse box: width, height, its sizes (largest first). The verse takes the largest size that holds it whole;
// one too long for the smallest size is shown in parts that end at a pause, turned by a button.
const BOX = { small: [122, 60, [15, 13]], medium: [302, 62, [17, 15]], large: [302, 204, [34, 28, 20, 17, 15]], extraLarge: [302, 140, [28, 20, 17, 15]], extraWide: [335, 204, [28, 20, 17, 15]] };
const lineH = font => font * 1.2 + 3;
const perLine = (w, font) => Math.floor(w / (0.6 * font)) * 0.8;
const most = (h, font) => Math.max(1, Math.floor((h + 3) / lineH(font)));
const fit = (text, family) => {
  const [w, h, sizes] = BOX[family] || BOX.large;
  for (const font of sizes) if (Math.ceil(text.length / perLine(w, font)) <= most(h, font)) return { font, lines: most(h, font), parts: [text] };
  const font = sizes[sizes.length - 1];
  return { font, lines: most(h, font), parts: partsFor(text, most(h, font) * perLine(w, font)) };
};
const partsFor = (text, cap) => {
  const n = Math.ceil(text.length / cap), aim = Math.min(cap, text.length / n * 1.15);
  const bits = text.match(/[^,;:.?!]+[,;:.?!]*\s*/g) || [text], out = [];
  let cur = "";
  for (let bit of bits) {
    while (bit.length > cap) { const cut = bit.lastIndexOf(" ", cap); if (cur) { out.push(cur.trim()); cur = ""; } out.push(bit.slice(0, cut).trim()); bit = bit.slice(cut + 1); }
    if ((cur + bit).length > aim && cur) { out.push(cur.trim()); cur = ""; }
    cur += bit;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
};
// the usual short names of the books, for a reference that is too wide for its line
const SHORT = { "Psalm": "Ps.", "Lamentations": "Lam.", "Philippians": "Phil.", "Deuteronomy": "Deut.", "1 Corinthians": "1 Cor.", "2 Corinthians": "2 Cor.", "Colossians": "Col.",
  "Zephaniah": "Zeph.", "Jeremiah": "Jer.", "Ephesians": "Eph.", "Galatians": "Gal.", "Hebrews": "Heb.", "Proverbs": "Prov.", "Matthew": "Matt.", "2 Timothy": "2 Tim.", "Romans": "Rom.", "Isaiah": "Isa.", "Joshua": "Josh." };
const refFor = (ref, font, room) => { if (ref.length * 0.6 * font <= room * 0.9) return ref; const book = ref.replace(/ [\d:–-]+$/, ""); return SHORT[book] ? SHORT[book] + ref.slice(book.length) : ref; };

const t = (s, font, weight, color, o = {}) => Text(String(s), { font, weight, color, lineLimit: 1, ...o });
const turn = (label, icon, low, tap) => Button({ action: "next" }, Icon(icon, { label, font: 17, weight: "semibold", color: REF, width: 32, height: 32, effect: { value: tap }, ...(low ? { frameAlign: "bottom" } : {}) }));

widget = {
  layout: 2,
  initialState: { part: null },
  refreshMinutes: 720,
  timeline(ctx) { return midnights(ctx.now); },
  actions: {
    next(ctx) {
      const day = dayOf(ctx.now, ctx.timeZone), f = ctx.family, n = fit(verseOf(day)[1], f).parts.length;
      const p = ctx.state.part && ctx.state.part.day === day ? ctx.state.part : { day };
      ctx.state.part = { ...p, [f]: ((p[f] || 0) + 1) % n };
    },
  },
  render(ctx) {
    const f = ctx.family, day = dayOf(ctx.now, ctx.timeZone), [ref, text] = verseOf(day);
    const { font, lines, parts } = fit(text, f), [boxW, boxH] = BOX[f] || BOX.large;
    const p = ctx.state.part && ctx.state.part.day === day ? ctx.state.part[f] || 0 : 0, k = Math.min(p, parts.length - 1);
    const last = k === parts.length - 1, more = parts.length > 1;
    const small = f === "small", medium = f === "medium", arc = ARC[f] || 36;
    const refFont = small ? 15 : medium ? 20 : 28;
    const tick = day * 100 + k;
    const button = VStack({ hidden: !more, margin: { trailing: -4 } },
      turn(last ? "Back to the start of the verse" : "Next part of the verse", last ? "arrow-counter-clockwise" : "caret-right", small, k));
    // the low sun: half a disc on the bottom edge, in the middle
    const sun = VStack({ spacing: 0, ...FULL }, Spacer(),
      Path({ d: [["M", 0, 1], ["A", 0.5, 1, 1, 180, 360], ["Z"]], fill: SUN, width: arc * 2, height: arc }));
    const heroRef = t(refFor(ref, refFont, boxW), refFont, "bold", REF, { height: Math.ceil(refFont * 1.2), maxWidth: "infinity", frameAlign: "center", minScale: 0.8, accentable: true, id: "ref" + day, transition: "push:bottom", animation: { curve: "smooth", duration: 0.6, value: day } });
    const verse = Text(parts[k], { font, weight: "regular", color: INK, lineLimit: lines, textAlign: "center", height: boxH, maxWidth: "infinity", frameAlign: "center", id: "verse" + tick, transition: "push:trailing", animation: { curve: "snappy", duration: 0.5, value: tick } });
    const dateLine = t(sayDay(day, ctx.locale, { weekday: "long", month: "long", day: "numeric" }) + (more ? " · " + (k + 1) + " of " + parts.length : ""), 15, "regular", GRAY, { maxWidth: "infinity", frameAlign: "leading", minScale: 0.8, contentTransition: "numericText", animation: { curve: "smooth", duration: 0.4, value: tick } });
    const card = (body) => ZStack({ fullBleed: true, padding: 0, containerBackground: SKY, tint: REF, color: INK, lineGap: 3, ...FULL }, sun, body);
    const pad = { top: 16, leading: 20, trailing: 20, bottom: arc >= 30 ? arc + 12 : 20 };
    const top = HStack({ spacing: 8, height: 32, maxWidth: "infinity" }, dateLine, button);

    if (small) return card(VStack({ align: "center", spacing: 0, padding: pad, ...FULL }, heroRef, Spacer({ minLength: 4, maxHeight: 4 }), verse, Spacer({ minLength: 0 }),
      HStack({ height: 32, maxWidth: "infinity" }, Spacer(), button)));
    if (medium) return card(VStack({ align: "center", spacing: 6, padding: pad, ...FULL },
      HStack({ spacing: 8, height: 32, maxWidth: "infinity" }, t(refFor(ref, 20, 170), 20, "bold", REF, { maxWidth: "infinity", frameAlign: "leading", layoutPriority: 1, accentable: true, id: "ref" + day, transition: "push:bottom", animation: { curve: "smooth", duration: 0.6, value: day } }),
        t(sayDay(day, ctx.locale) + (more ? " · " + (k + 1) + "/" + parts.length : ""), 15, "regular", GRAY, { fixedSize: true, contentTransition: "numericText", animation: { curve: "smooth", duration: 0.4, value: tick } }), button),
      verse, Spacer({ minLength: 0 })));
    const main = [top, verse, heroRef];
    const used = 16 + 32 + 8 + boxH + 8 + 34 + 12, rest = ctx.height - used - pad.bottom;
    const pitch = Math.max(32, Math.floor((rest - 32) / 7));
    const weekRow = d => HStack({ spacing: 12, height: f === "extraLarge" ? pitch : 32, maxWidth: "infinity" },
      t(sayDay(d, ctx.locale, { weekday: "short" }), 15, d === day ? "semibold" : "regular", d === day ? REF : GRAY, { width: 48, frameAlign: "leading" }),
      t(verseOf(d)[0], 15, d === day ? "semibold" : "regular", d === day ? INK : GRAY, { maxWidth: "infinity", frameAlign: "leading" }));
    const week = List({ id: "week", spacing: 0 },
      Header({ height: 32 }, t("This week", 17, "semibold", INK, { maxWidth: "infinity", frameAlign: "leading", minScale: 0.8 })),
      weekOf(day).map(weekRow));
    if (f === "extraWide") return card(HStack({ spacing: 32, align: "top", padding: pad, ...FULL },
      VStack({ align: "center", spacing: 8, ...FULL, frameAlign: "top" }, ...main),
      VStack({ align: "leading", spacing: 0, ...FULL, frameAlign: "topLeading" }, week)));
    if (f === "extraLarge") return card(VStack({ align: "center", spacing: 8, padding: pad, ...FULL }, ...main, Spacer({ minLength: 4, maxHeight: 4 }), week));
    return card(VStack({ align: "center", spacing: 8, padding: pad, ...FULL }, ...main, Spacer({ minLength: 0 })));
  },
  extraWide: ctx => widget.render(ctx),
};
