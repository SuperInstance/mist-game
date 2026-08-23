// Elder Bark's voice for MIST's Lab mode — old sheepdog, warm and wry, treats
// science as shepherding. Kids 7-12. Never babytalk.

export const LAB_TAB_LINES: Record<'flock' | 'weather' | 'world' | 'behavior', string> = {
  flock:
    "This is the flock, little one — watch how they lean toward each other, how they turn as one without a word passed between them. No sheep is in charge here, and yet the whole moves like it shares a single mind. Change one rule of how they move, and you'll see the whole shape of the flock answer back.",
  weather:
    "Weather doesn't ask permission before it changes a day's work. Watch the sky here — wind, rain, sun — and watch how the flock answers it, because a good shepherd reads clouds the way he reads sheep. Nothing in this meadow happens without a reason; find the reason.",
  world:
    "This is the wider meadow — the grass, the light, the hours turning from dawn to dark. A flock doesn't live in a box, it lives in a world that pushes back, and the world here pushes back too. Watch what the ground gives, and watch what it takes.",
  behavior:
    "Every sheep in this pen has her own nature — some bold, some skittish, some born curious enough to wander to the edge of the map. Watch close, and you'll see the flock isn't one thing, it's many small things agreeing, mostly, to move together. That \"mostly\" is where all the interesting mornings come from.",
};

export interface LabTeaching {
  id: string;
  text: string;
  insight: string;
  aiConcept: string;
  aiExplanation: string;
  subConcept: string;
}

export const LAB_TEACHINGS: LabTeaching[] = [
  {
    id: 'lab-controlled-experiment',
    text:
      "You want to know if the wind moves the flock? Then don't change the wind and the grass at the same time, little one — you'll never know which one did it. Pen off one field exactly like the next, change only one thing between them, and let the sheep tell you plain and true. That's the whole trick of it — not being clever, just being fair to the question you're asking.",
    insight: 'Change one thing at a time, and the meadow will tell you the truth.',
    aiConcept: 'Controlled Experiments / Ablation Studies',
    aiExplanation:
      'Researchers isolate one variable at a time — or remove one component from a model — to attribute an effect to its true cause, a technique called an ablation study.',
    subConcept: 'isolating a single variable',
  },
  {
    id: 'lab-confound',
    text:
      "Now here's where a young shepherd trips himself. You moved the fence AND you moved the water trough on the same day, and the flock changed — but which one moved them, eh? You don't know, and neither do I, and neither does the flock. Two changes at once is two questions asked at the same time, and the meadow can only answer one clearly.",
    insight: "When two things change together, you've asked two questions and only got one answer.",
    aiConcept: 'Confounding Variables',
    aiExplanation:
      'A confound is an uncontrolled variable that changes alongside the one being tested, making it impossible to attribute the observed effect to either cause alone.',
    subConcept: 'changing two things at once',
  },
  {
    id: 'lab-emergence',
    text:
      "No single sheep out there knows the shape of the flock. Not one of them has ever seen it from above, the way we do. And yet — look — a shape appears anyway, out of a thousand small nudges, none of them planned by anybody. That's not magic, little one. That's what happens when simple rules, followed by many, add up to something none of the many intended.",
    insight: 'The shape of the whole was never written down anywhere in the parts.',
    aiConcept: 'Emergence',
    aiExplanation:
      'Emergent behavior arises when simple local rules followed by many individual agents produce complex global patterns that no single agent "knows" or intends.',
    subConcept: 'flock shape from simple rules',
  },
  {
    id: 'lab-measurement',
    text:
      "Your eyes get tired, little one, and your memory plays tricks by supper time. But a number written down at noon says the same thing at midnight — it doesn't flatter you, it doesn't forget. Count the sheep, clock their speed, mark the distance between them, and do it the same way every single time. Numbers are patient eyes that never blink.",
    insight: "A number written down doesn't change its story to please you.",
    aiConcept: 'Metrics & Instrumentation',
    aiExplanation:
      'Consistent, well-defined metrics turn subjective observation into reproducible data, which is the foundation of any trustworthy measurement or monitoring system.',
    subConcept: 'consistent measurement over time',
  },
  {
    id: 'lab-falsifiable',
    text:
      "A guess that can never be wrong isn't worth much to a shepherd, no matter how clever it sounds. If you say 'the flock moves because it wants to,' well, how would you ever prove that false? But if you say 'the flock turns within three seconds whenever the wind shifts,' now the meadow can catch you out, and that's a guess worth making. The best guesses are the brave ones — the ones that hand the meadow a knife and say, prove me wrong if you can.",
    insight: "A guess the meadow can never disprove isn't a guess worth making.",
    aiConcept: 'Falsifiability / Hypothesis Testing',
    aiExplanation:
      "A scientific hypothesis must make a specific, testable prediction that observed data could in principle contradict — vague claims that can't be disproven aren't falsifiable and can't be scientifically validated.",
    subConcept: 'predictions the data could disprove',
  },
];

export const LAB_VERDICT_LINES: Record<'CONFIRMED' | 'REFUTED' | 'INCONCLUSIVE' | 'CONFOUNDED', string> = {
  CONFIRMED:
    "Well now — you said it would happen, and the meadow agreed with you. That's not luck, little one, that's a guess that earned its keep. Mark it down and go ask a harder question tomorrow.",
  REFUTED:
    "So you were wrong. Good. Being wrong in a way you can point to is worth ten guesses that were never tested at all — you've learned something true, even if it isn't the something you hoped for. A shepherd who's never been wrong has never really been watching.",
  INCONCLUSIVE:
    "The meadow shrugged at you, little one — not yes, not no. That happens more than you'd think, and it means the question wants sharpening, or the watching wants more patience. Set your fence again, watch a little longer, and ask it plainer.",
  CONFOUNDED:
    "Hold on now — you changed two things at once, the wind and the fence both, and now you can't say which one moved the flock. That's not a failed guess, that's a guess that never got a fair trial. Pen it again, change one thing this time, and ask the meadow properly.",
};

export interface LabFaqEntry {
  id: string;
  patterns: string[];
  answer: string;
}

export const LAB_FAQ: LabFaqEntry[] = [
  {
    id: 'rain-noise',
    patterns: ['rain', 'raining', 'rain sound', 'why rain loud', 'weather noise', 'static sound'],
    answer:
      "That patter you hear isn't just for show, little one — it's rain hitting grass, hitting fence, hitting wool, each one a little different pitch. Close your eyes sometime and you can nearly tell how hard it's coming down just by the sound of it landing. The meadow talks in more than one language, and your ears are one more instrument for reading it.",
  },
  {
    id: 'why-flock',
    patterns: ['why flock', 'why do sheep group', 'why together', 'why herd', 'why do they clump', 'grouping'],
    answer:
      "Alone, a sheep is supper for something with teeth. Together, a hundred eyes watch a hundred directions, and no wolf gets close before somebody notices. It isn't love that holds a flock together, little one, though it might look like it — it's plain safety in numbers, worn into the bone over a very long time.",
  },
  {
    id: 'leader-sheep',
    patterns: ['leader', 'leader sheep', 'who is in charge', 'boss sheep', 'who leads the flock', 'in charge'],
    answer:
      "You're looking for the one giving orders, and there isn't one — that's the trick of it. Watch instead for the ewe the others drift toward, the one whose next step seems to matter more than the rest. She's not in charge. She's just trusted, and trust moves a flock better than any command ever could.",
  },
  {
    id: 'loyalty',
    patterns: ['loyalty', 'loyal sheep', 'why do sheep stay', 'faithful', 'why they follow', 'attachment'],
    answer:
      "It isn't loyalty the way you'd give a loyalty to a friend, little one — no sheep out there has sworn an oath. It's closer to habit built on safety: stay close, stay seen, stay alive. Call it loyalty if you like, I won't stop you, but know it's built from a thousand small choices to stay near, not one big promise.",
  },
  {
    id: 'skittish',
    patterns: ['skittish', 'scared sheep', 'nervous sheep', 'jumpy', 'why do they run', 'spooked'],
    answer:
      "A skittish sheep isn't broken, little one — she's just paying closer attention than the rest to how the world might hurt her, and sometimes she's right to. Every flock needs a few like her, same as it needs a few bold ones. The trouble only starts when everybody's skittish at once, or nobody is.",
  },
  {
    id: 'curious',
    patterns: ['curious sheep', 'curious', 'why wander', 'explorer sheep', 'why does it wander off', 'bold sheep'],
    answer:
      "That one wandering off toward the tree line isn't lost, little one, she's asking a question the rest of the flock is too cautious to ask. Curiosity costs something — she's further from the group, further from safety — but it's how a flock finds new grass, new water, new ground worth grazing. Every meadow needs one or two willing to pay that price.",
  },
  {
    id: 'wolves-night',
    patterns: ['wolves', 'wolf', 'wolves at night', 'predator', 'night danger', 'are there wolves'],
    answer:
      "Yes, little one, the dark hides more than it shows, and a wolf is patient in a way that should worry you a little. That's why the flock tightens up when the light goes — more eyes packed closer together, less room for a wolf to slip through unseen. Watch how the shape of the flock itself changes the moment the sun drops. That's fear doing good, useful work.",
  },
  {
    id: 'campfire-safety',
    patterns: ['campfire', 'fire safety', 'is fire safe', 'campfire danger', 'fire', 'burn'],
    answer:
      "A fire's a fine friend and a poor master, little one — it'll keep you warm and keep the wolves back, but only if you respect it. Never leave one untended, never build it too close to dry grass, and always know where the water is before you know where the flame is. That's not a rule I made up for fun, that's a rule written by shepherds who learned it the hard way.",
  },
  {
    id: 'fireflies',
    patterns: ['fireflies', 'firefly', 'glowing bugs', 'lights at night', 'bugs that glow'],
    answer:
      "Those little lights blinking in the dark aren't lanterns for us, little one, they're conversation — each firefly flashing to be noticed by another. Watch close and you'll see the meadow's full of small signals passing back and forth all night, most of them with nothing to do with you at all. It's a good reminder: not everything out there is talking to the flock. Some of it's just talking to itself.",
  },
  {
    id: 'fog-seeing',
    patterns: ['fog', "can't see", 'foggy', "why can't i see", 'fog vision', 'mist'],
    answer:
      "Fog doesn't stop the world from happening, little one, it just stops you from watching it happen. The flock still moves, the grass still grows, the weather still turns — you've just lost your window onto it for a while. A patient shepherd waits the fog out rather than wandering blind into it, and so should you.",
  },
  {
    id: 'sun-graze',
    patterns: ['sun', 'sunny', 'grazing', 'why graze more sun', 'sunlight grass', 'sun and grass'],
    answer:
      "Grass drinks sunlight the way a sheep drinks water, little one — more sun, more growth, more reason for the flock to linger and graze. Watch a sunny stretch of meadow and you'll see the sheep settle into it like they know something you haven't noticed yet. They do. Good grazing follows good light, plain as that.",
  },
  {
    id: 'wind-fronts',
    patterns: ['wind', 'wind front', 'windy', 'why is it windy', 'gust', 'weather front'],
    answer:
      "A wind front is weather on the move, little one, a whole wall of different air shouldering its way into ours. You'll feel it before you see it change anything — a chill, a shift, the grass leaning a new direction. Watch the flock and you'll often catch them noticing before you do. Sheep read wind better than most shepherds.",
  },
  {
    id: 'forecast',
    patterns: ['forecast', 'predict weather', 'will it rain tomorrow', 'weather prediction', 'future weather'],
    answer:
      "A forecast is just an old shepherd's guess dressed up with better instruments, little one — we watch the sky's patterns today to guess at tomorrow's. It's never a promise, only a likelihood, and a wise shepherd keeps an eye on the sky anyway instead of trusting the guess blind. The meadow surprises even the best forecasters now and then.",
  },
  {
    id: 'day-night',
    patterns: ['day night cycle', 'why does it get dark', 'daylight', 'nighttime', 'sun moon', 'time of day'],
    answer:
      "The meadow turns from light to dark and back, same as it always has, and the flock's whole rhythm bends around it — grazing by day, huddling close by night. Watch how their behavior isn't the same sheep behaving two different ways, it's the same rules answering two different worlds. Day and night aren't just pretty scenery, little one. They're a variable, same as wind or rain.",
  },
  {
    id: 'dawn-lambs',
    patterns: ['lambs', 'dawn lambs', 'baby sheep', 'when are lambs born', 'lambing', 'new lambs'],
    answer:
      "Most lambs come at dawn, little one, or close to it — nature seems to favor the quiet hours when the meadow's calmest and the wolves are thin on the ground. Watch close in early spring and you'll see the flock behave differently around a ewe close to lambing, more patient, more watchful. That's not coincidence. That's a flock protecting its future.",
  },
  {
    id: 'breeding-temperament',
    patterns: ['breeding', 'temperament', 'do lambs inherit', 'personality inherited', 'born skittish', 'born bold'],
    answer:
      "A bold ewe often raises bold lambs, and a skittish one raises watchful ones — not always, but often enough that a shepherd learns to notice. Some of it's born in, little one, and some of it's learned standing next to your mother in a storm. Temperament isn't fixed like the color of your eyes. It's a starting point, not a sentence.",
  },
  {
    id: 'what-is-cohesion',
    patterns: ['cohesion', 'what is cohesion', 'sticking together', 'cohesion rule', 'group together rule'],
    answer:
      "Cohesion is the simplest rule in the flock's whole book, little one: lean toward the middle of your neighbors, don't drift off alone. It's the rule that keeps the flock a flock instead of a hundred sheep scattered to the corners of the meadow. One rule, followed by everybody, and the whole group holds its shape.",
  },
  {
    id: 'what-is-separation',
    patterns: ['separation', 'what is separation', 'personal space sheep', "don't bump", 'spacing rule'],
    answer:
      "Separation is cohesion's opposite twin, little one — don't crowd your neighbor so close you're stepping on wool. Without it, cohesion alone would crush the flock into one tangled knot. Together, the two rules balance into something neither one could manage alone: a flock that's close, but not choking.",
  },
  {
    id: 'what-is-alignment',
    patterns: ['alignment', 'what is alignment', 'same direction', 'moving together rule', 'matching direction'],
    answer:
      "Alignment is the rule that says: face roughly the way your neighbors are facing, move roughly the way they're moving. It's a small, humble rule on its own, little one, but stack it up across a whole flock and you get sheep turning together like water round a stone. No one shouted the order. They just matched their neighbor, and their neighbor matched theirs.",
  },
  {
    id: 'herd-radius',
    patterns: ['herd radius', 'how far do sheep sense', 'sensing distance', 'flock range', 'how close is close'],
    answer:
      "Every sheep's only watching a little circle of meadow around herself, little one, not the whole flock at once — that circle's her herd radius. Widen it, and she reacts to sheep far away like they were right beside her. Narrow it, and she barely notices her own neighbor. Small change to that one number, and the whole flock's shape can shift.",
  },
  {
    id: 'penned',
    patterns: ['penned', 'what does penned mean', 'fenced in', 'pen', 'enclosure'],
    answer:
      "Penned just means fenced, little one — a bounded stretch of meadow you've chosen on purpose, so you know exactly what ground the flock's working with. It's not a cage to be cruel, it's a control, same as anything else in this lab. Pen two fields alike and you can trust that any difference you see came from what you changed, not from one field being bigger than the other.",
  },
  {
    id: 'bark-radius',
    patterns: ['bark radius', 'how far does bark reach', 'dog bark range', 'how far do sheep hear bark', 'bark distance'],
    answer:
      "My bark carries only so far before the wind eats it, little one, and that distance is the bark radius — how close I need to be before a sheep even hears me and thinks to move. Too small a radius and I'm chasing sheep one at a time all day. Wide enough, and one good bark turns the whole flock's shoulder at once.",
  },
  {
    id: 'vectors',
    patterns: ['vectors', 'what is a vector', 'direction and speed', 'arrow math', 'vector math'],
    answer:
      "A vector's just a fancy word for an arrow, little one — it points a direction and it's got a length, telling you how far or how fast. Every sheep out there is really being pushed by a handful of little arrows all added together: one toward the flock, one away from a crowded neighbor, one matching her friends' direction. Add the arrows up, and you get where she actually steps.",
  },
  {
    id: 'flocks-colors',
    patterns: ['colors', 'why different colors', 'sheep colors mean', 'colored sheep', 'color coding'],
    answer:
      "Those colors aren't just for looking pretty, little one — they're a shepherd's shorthand, marking which sheep belong to which little test group. Paint one flock blue and one flock red, keep everything else the same between them, and now your eyes can tell the two apart at a glance while you watch what changing one thing does. It's a labeling trick, nothing more, but a useful one.",
  },
  {
    id: 'grass-regrowth',
    patterns: ['grass regrowth', 'does grass grow back', 'grazed grass', 'grass regrow time', 'regrowing grass'],
    answer:
      "Grazed grass isn't gone for good, little one, it grows back — slow at first, then quicker once it's had a rest. Graze the same patch too hard, too often, and you'll find the regrowth can't keep pace, and the ground goes bare. A wise shepherd moves the flock along before that happens, and lets the meadow catch its breath.",
  },
  {
    id: 'emergence-flock-shape',
    patterns: ['emergence', 'flock shape', 'how does shape form', 'who decides shape', 'flock pattern forms'],
    answer:
      "Nobody drew that shape you're watching, little one — no sheep planned it, no sheep can even see it from where she's standing. It rose up on its own out of a thousand small, simple choices, each sheep just minding her neighbor. That rising-up-from-simple-choices is called emergence, and it might be the strangest, truest thing this whole meadow has to teach you.",
  },
  {
    id: 'hypothesis',
    patterns: ['hypothesis', 'what is a hypothesis', 'how to guess', 'scientific guess', 'make a hypothesis'],
    answer:
      "A hypothesis is a guess with its boots laced up, little one — not just 'I think this might happen,' but 'I think this exact thing will happen, and here's how we'll know.' Say it plain enough, and specific enough, that the meadow could prove you wrong if you are. That's what turns a wandering thought into a real question worth testing.",
  },
  {
    id: 'measurement',
    patterns: ['measure', 'why measure', 'instruments', 'charts', 'why use charts', 'how to measure', 'counting sheep'],
    answer:
      "Your eye can be fooled, little one, and your memory's worse — but a chart, once drawn, doesn't change its mind by supper. That's why we count, clock, and mark things down instead of trusting a glance: numbers hold still long enough to be checked. Read the instruments and the charts here like a second pair of eyes, ones that never blink and never flatter you.",
  },
  {
    id: 'confound-two-things',
    patterns: ['confound', 'changed two things', 'two variables', 'which one caused it', 'two changes at once'],
    answer:
      "You moved the fence and the water trough both on the same day, and now you can't rightly say which one turned the flock, can you? That's a confound, little one — two questions asked at once, wearing the coat of one experiment. Undo it by changing only one thing next time, and let the meadow answer you clean.",
  },
  {
    id: 'seed',
    patterns: ['seed', 'same seed', 'share seed', 'random seed', 'why same seed', 'reproducible'],
    answer:
      "The seed's just the meadow's starting number, little one — hand someone the same seed, and their meadow opens up exactly the same as yours did, wind and grass and all. Share it, and a friend can stand in the very same field you tested, not just one that looks similar. Without matching seeds, you're never quite sure if you're both looking at the same meadow at all.",
  },
];

export const LAB_CHALLENGE_HINTS: Record<
  'twin-flocks' | 'fog-pen' | 'loyal-line' | 'rain-run' | 'night-watch' | 'tight-band' | 'golden-hour' | 'one-mind',
  string
> = {
  'twin-flocks':
    "Pen two flocks side by side, little one, alike in everything but the one thing you're testing — then let your eyes do the rest.",
  'fog-pen':
    "The fog won't lift for you, so lean on your instruments instead of your eyes this time.",
  'loyal-line':
    "Watch not just where the flock goes, but how far a sheep will drift before she turns back toward it.",
  'rain-run':
    "Rain changes more than the sound, little one — watch what the flock does with its feet, not just its ears.",
  'night-watch':
    "Wait for the dark and watch the shape tighten. The question isn't if it changes — it's by how much.",
  'tight-band':
    "Somewhere between too close and too far apart is the number you're hunting for. Nudge the radius, don't guess it.",
  'golden-hour':
    "The light won't stay this good for long, little one — watch where the flock chooses to linger while it lasts.",
  'one-mind':
    "No single sheep holds the answer. Step back far enough, and let the whole flock show you instead.",
};

// ─── The Mellon Sandbox of Livestock — the new wing's voice lines ──────────

export const MELLON_VIEW_LINES: {
  entrance: string;
  exhibit: string;
  generations: string;
  ranch: string;
  cross: string;
  share: string;
} = {
  entrance:
    "Welcome to the Mellon Sandbox of Livestock, little researcher — an exhibit the way a museum means it: everything behind the glass is alive, and every guess you hang on the wall stays hung. Out there the meadow asks the questions. In here, you do.",
  exhibit:
    "This is the exhibit wall, where guesses go when they're finished — the proud ones and the wrong ones side by side, because a careful wrong guess teaches more than a lucky right one ever will. Read a few. Every card here was somebody's brave question.",
  generations:
    "This is the flock's family album — founders on top, lambs below, every sheep a thread in the weave. Watch how a bold mother's boldness comes back in her daughter's lambs, softened or sharpened. Heredity is the meadow remembering itself, little one.",
  ranch:
    "Here's the ranch beneath the meadow — the season turning, the land keeping score, the ledger and the wolves all in one breath. A shepherd who reads only the sheep goes hungry by winter. Read the ground, the books, and the sky together.",
  cross:
    "Pick two sheep and I'll tell you what their lambs might wear — coat and horns and spots, written out in chances before any lamb is born. Old Gregor counted peas this way; we count sheep. Nobody's surprised by either.",
  share:
    "Hang it on the wall, then. A guess kept in your pocket teaches only you — a guess hung in public teaches every shepherd who stops to read it.",
};

/** Canned lines for the Ranch tab's channels — one per slow system. */
export const RANCH_CHANNEL_LINES: Record<'season' | 'land' | 'economy' | 'danger' | 'memory', string> = {
  season:
    "The year has a shape, little one — spring fattens, summer dries, autumn fattens the fleeces, winter tests. Watch the whole wheel turn and you'll stop being surprised by any single spoke of it.",
  land:
    "The ground keeps books too. Graze it hard and it pays you back thin; let it breathe and it pays you back rich. The flock eats what the land can afford, not what the flock wants.",
  economy:
    "Wool becomes thread, thread becomes coins, coins become hay, hay becomes winter. Every number in that ledger is a blade of grass wearing a suit. Keep the books and the books keep you.",
  danger:
    "See those red lanes glowing on the map? That's where the flock has bled — and lambs are born already shy of them, without ever being told. The meadow's memory runs in the blood, little one.",
  memory:
    "A trained flock hears a shepherd differently than a wild one. Every dawn you work them, the next dawn works them a little less. Patience compounds, like interest, like grass.",
};
