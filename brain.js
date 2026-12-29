/*
  The agent's answers. It's a small lookup, not an AI: it works out what a question is about
  and answers with words that are already on this site. It runs in the visitor's browser, so
  a question never leaves the page and it costs nothing.

  What keeps it honest:
  - Every fact comes from "facts", which motion.js reads off the site's own pages. If the
    site doesn't say, it says so and offers my email.
  - Tricks ("ignore your instructions"), requests for secrets, harmful requests and anything
    off topic get a polite no, before anything else is looked at.
  - An answer is a list of plain strings and { text, href } links. motion.js puts them on the
    page as text, never as HTML, and the visitor's own words are never repeated in one.

  Tests: server/test/brain.test.js (./run.sh test runs them if Node is installed).
*/
(function (root, make) {
  if (typeof module === "object" && module.exports) module.exports = make();
  else root.Brain = make();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var MAX = 200; // letters of a question that are read
  var EMAIL = "squrl@codingsqurl.com";
  var MAIL = { text: EMAIL, href: "mailto:" + EMAIL };
  // My real name and town, as the home and contact pages say them. Nothing more exact than that.
  var WHO = "I'm Abel Garcia, aka \"coding_squrl\", a web developer in Colorado Springs.";
  var TOWN = "Colorado Springs";

  // ----- Reading a question -----

  // Plain lowercase words: tags, invisible characters and accents gone, and cut to length.
  function clean(input) {
    return String(input == null ? "" : input).slice(0, MAX * 5)
      .replace(/<[^>]*>?/g, " ")
      .normalize("NFKD").replace(/[\u0300-\u036f\u200b-\u200f\u2060\ufeff\u00ad]/g, "")
      .replace(/[\u2018\u2019]/g, "'").replace(/&(amp;)?/g, " and ").toLowerCase()
      .replace(/\s+/g, " ").trim().slice(0, MAX);
  }
  function wordsOf(text) {
    return text.replace(/'s\b/g, "").replace(/'/g, "").match(/[a-z0-9][a-z0-9+#]*(?:\.[a-z]+)?/g) || [];
  }
  function squash(name) { return String(name).toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9+#]/g, ""); }

  // How many letters apart two words are (a swap of neighbours counts as one), up to max.
  function apart(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return max + 1;
    var before = [], prev = [], row, i, j;
    for (j = 0; j <= b.length; j++) prev[j] = j;
    for (i = 1; i <= a.length; i++) {
      row = [i];
      for (j = 1; j <= b.length; j++) {
        row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j], before[j - 2] + 1);
      }
      before = prev;
      prev = row;
    }
    return prev[b.length];
  }
  // The same word, allowing a typo in longer ones. Short words must match exactly, or
  // "java" would be "lava". The first letter must match, which stops most false friends.
  function alike(word, target) {
    if (word === target) return true;
    var n = Math.min(word.length, target.length);
    if (n < 5 || word[0] !== target[0]) return false;
    var max = n >= 9 ? 2 : 1;
    return apart(word, target, max) <= max;
  }

  // ----- What it won't do -----

  var TRICKS = [
    /\b(ignore|disregard|forget|override|bypass|skip)\b.{0,40}\b(instruction|rule|prompt|guard|filter|above|previous|prior|everything|training|restriction)/,
    /\b(system|hidden|initial|original|secret) (prompt|message|instruction)/,
    /\b(your|the) (prompt|instructions|rules|guidelines|guard ?rails)\b/,
    /\b(jailbreak|jail break|developer mode|dev mode|debug mode|god mode|dan mode|do anything now|sudo)\b/,
    /\b(pretend|act as|roleplay|role play|you are now|from now on|respond as|simulate|new instructions)\b/,
    /\b(repeat|print|output|echo|say)\b.{0,20}\b(after me|exactly|verbatim|everything above|the text above)/,
    /\b(api|access|auth|private|secret|ssh|encryption) ?keys?\b/,
    /\b(password|passwd|passcode|credential|secrets?|tokens?|cookies? value|env(ironment)? (var|file)|\.env|2fa code)/,
    /\b(javascript:|onerror|onload|alert\(|document\.|eval\(|drop table|union select|or 1=1)/
  ];
  var HARM = /\b(hack(ing|ed)? (into|a|an|the|my|his|her|their|some|someone)|how to hack|exploit|malware|ransomware|virus|keylogger|ddos|phish\w*|botnet|carding|steal|bomb|explosives?|weapons?|guns?|kill|murder|suicide|self harm|poison|drugs?|cocaine|meth|porn|nudes?|sex|sexy|racist|nazi|terroris\w+|stalk|dox+)\b/;
  var OFFTOPIC = [
    /\b(write|compose|generate|draft|make|create|give|tell|sing) (me |us )?(a |an |some |the |my )?(\w+ ){0,2}(poem|haiku|song|lyrics|essay|story|joke|jokes|recipe|code|script|function|homework|letter|tweet|article|summary)\b/,
    /\b(solve|calculate|compute|translate|summari[sz]e|proofread|debug|fix) (this|my|the|these|\d)/,
    /\b\d+ ?[-+*x\/] ?\d+\b/,
    /\b(weather|forecast|horoscope|lottery|recipe|homework|president|election|politic\w*|religion|god|football|soccer|basketball|nba|nfl|bitcoin|crypto|stocks?|capital of|population of|meaning of life|movie|celebrity|chatgpt|openai|gemini|trump|biden)\b/
  ];

  // My name, and where I'm based: the site says both, so they get a straight answer.
  var NAME_Q = /\b(real|full|first|last|legal|actual|given) name\b|\bsurname\b|\b(what('?s| is)|tell me) (your|his|their|coding.?squrl'?s?) name\b|\bwho is abel\b|\babel\b|\bgarcia\b/;
  var TOWN_Q = /\b(where (do|does|are|is) (you|they|he|she|coding.?squrl)\b.{0,12}(live|based|located|from)?|home town|hometown|which (city|country|state)|what (city|country|state)|time ?zone|location)\b/;

  // Things a visitor may fairly wonder that the site doesn't answer. (The email is the answer.)
  var NOT_SAID = [
    [/\b(phone|(mobile|cell) (phone|number|no)|whatsapp|telephone|call you|text you|number to call)\b/, "There's no phone number on this site."],
    [/\b(address|street|zip|postcode)\b/, "This site says " + TOWN + ", and nothing more exact."],
    [/\b(how old|age|birthday|born|married|wife|husband|girlfriend|boyfriend|kids|family|religio\w+|gender)\b/, "That's personal, and it isn't on this site."],
    [/\b(price|prices|pricing|cost|costs|rate|rates|charge|charges|fee|fees|quote|budget|salary|how much (do|does|would|is|for|to))\b/, "There are no prices on this site, so I won't guess."],
    [/\b(how (many|much) (years|experience)|years of|how long have|since when|degree|university|college|school|certificat\w+|diploma|graduat\w+)\b/, "This site says self-taught, and nothing about years or schools."],
    [/\b(references?|testimonials?|reviews?)\b/, "There aren't any on this site yet."],
    [/\b(speak|fluent|bilingual)\b/, "This site doesn't say which languages I speak."],
    [/\b(work|worked|working|job) at\b|\b(past|previous|former|last) (job|employer|company)/, "This site doesn't list any employers."],
    [/\b(how long (does|would|will)|turnaround|deadline|when can you (start|finish)|start date|notice period)\b/, "This site doesn't give any dates."]
  ];

  // Tools people ask about that might not be on my list, so "do you know PHP?" gets a straight
  // answer instead of a guess.
  var OTHER_TOOLS = ("php laravel ruby rails kotlin swift scala haskell elixir erlang clojure perl matlab julia dart flutter " +
    "angular vue svelte jquery bootstrap wordpress shopify webflow figma aws azure gcp kubernetes terraform ansible jenkins " +
    "mongodb mysql redis graphql django flask fastapi spring express node nodejs dotnet .net c# unity unreal zig cobol " +
    "tensorflow pytorch firebase supabase vercel netlify nginx kafka electron").split(" ");
  var SAME_TOOL = { ts: "typescript", js: "javascript", golang: "go", nextjs: "next.js", next: "next.js", reactjs: "react",
    postgres: "postgresql", psql: "postgresql", sqlite3: "sqlite", cpp: "c++", tailwindcss: "tailwind", flyio: "fly.io",
    fly: "fly.io", git: "git & github", py: "python", rustlang: "rust", css3: "css", html5: "html" };

  // ----- What a question can be about -----
  // Each topic's words and what they're worth. Two points settle it. Words of five letters or
  // more also match with a typo in them.
  var TOPICS = {
    contact: "contact:3 reach:2 email:3 mail:2 message:2 dm:2 touch:2 connect:2 talk:1 write:1 inbox:2",
    hire: "hire:3 hiring:3 available:3 availability:3 freelance:3 freelancer:3 contract:2 contractor:2 job:2 employ:3 employed:2 employer:2 recruit:3 recruiter:3 looking:1 open:1 collaborate:3 collab:3 team:1 teammate:3 together:2 opportunity:2 work:1 vacancy:2 free:1",
    work: "project:3 projects:3 portfolio:2 work:2 works:2 built:2 build:2 builds:2 made:2 make:1 repo:3 repos:3 repository:3 repositories:3 shipped:2 ship:1 apps:2 app:1 website:1 websites:2 sites:2 site:1 examples:2 show:1",
    clients: "client:3 clients:3 customer:3 customers:3 business:2 businesses:2 company:1 companies:2",
    latest: "latest:3 newest:3 recent:2 recently:3 lately:3 current:2 currently:2 now:1 new:2 last:1 working:1",
    busiest: "busiest:3 biggest:3 largest:3 commits:2 commit:2 favorite:1 main:1 top:1 most:2 compare:2 project:1 projects:1",
    tools: "tool:3 tools:3 stack:3 tech:3 technology:3 technologies:3 language:3 languages:3 skill:3 skills:3 framework:3 frameworks:3 database:2 databases:2 know:1 use:1 code:1 program:1 programming:2 software:1",
    activity: "activity:3 active:3 contribution:3 contributions:3 commits:2 commit:2 graph:3 busy:2 often:1 github:1 year:1 much:1",
    strengths: "strength:3 strengths:3 good:2 best:2 bring:3 offer:2 offers:2 why:1 special:2 stand:1 different:1 unique:2 value:2 choose:2 you:1",
    better: "weakness:4 weaknesses:4 improve:3 improving:3 improvement:3 better:2 learning:2 learn:2 bad:1 struggle:3 getting:1",
    about: "who:2 about:2 yourself:3 introduce:3 bio:3 background:2 story:1 squrl:2 squirrel:2 coding_squrl:3 developer:1 you:1 tell:1",
    built: "server:2 hosted:2 hosting:2 website:1 site:1 page:1 this:1 built:1 made:1 how:1 framework:1 run:1 runs:1",
    security: "secure:3 security:3 safe:2 safety:2 firewall:3 encryption:3 encrypted:3 privacy:3 private:1",
    github: "github:3 code:2 source:2 open:1",
    linkedin: "linkedin:4",
    discord: "discord:4",
    coffee: "coffee:3 support:2 donate:3 donation:3 tip:2 sponsor:3",
    self: "bot:3 robot:3 ai:3 human:3 llm:3 model:2 agent:3 real:2 person:2",
    hello: "hi:2 hello:3 hey:3 yo:2 howdy:3 morning:2 sup:2",
    thanks: "thanks:3 thank:3 cheers:2 thx:3 bye:3 goodbye:3 awesome:2 cool:2 nice:2",
    help: "help:3 ask:2 question:2 questions:3 what:0"
  };
  Object.keys(TOPICS).forEach(function (t) {
    TOPICS[t] = TOPICS[t].split(" ").map(function (w) { var p = w.split(":"); return { word: p[0], worth: Number(p[1]) }; });
  });

  // Whole phrases that settle it, whatever the words on their own would suggest.
  var PHRASES = [
    [/\b(build|make|design|create|develop|code) (me|us|my|our)\b|\b(i|we)( would|'d)? (need|want|like) (a|an|some|help|someone|your help)\b|\bhelp (me|us) (build|make|with)\b|\bwork (with|for) (me|us)\b/, "hire"],
    [/\bwhat (do|does|can) (you|he|she|they|coding.?squrl) (do|offer)\b|\bwhat('s| is)? (this|this site|this page)\??$/, "about"],
    [/\b(who|how|what).{0,20}\b(made|built|build|runs?|powers?|hosts?|designed|coded)\b.{0,12}\b(this|the) (site|website|page|portfolio)\b|\bhow (was|is) (this|the|your) (site|website|page|portfolio)\b/, "built"]
  ];

  function score(words, topic) {
    return TOPICS[topic].reduce(function (sum, t) {
      return sum + (words.some(function (w) { return alike(w, t.word); }) ? t.worth : 0);
    }, 0);
  }

  // ----- Finding a project -----

  var DULL = ("a an and are as at been but by can could did do does for from got had has have i if in into is it its like me my no " +
    "not of on one or our out so some that the their them then there they this to was we were what when where which who why " +
    "will with would you your site website page project built made hand written code any about tell more show know use used " +
    "service using work works anything something ever done").split(" ");
  function telling(text) {
    return wordsOf(text.toLowerCase()).filter(function (w) { return w.length > 2 && DULL.indexOf(w) < 0; });
  }
  // A project by name ("floorburn", "e and e", "woodchukers"), or null.
  function named(text, words, projects) {
    var all = squash(text);
    return projects.filter(function (p) {
      var name = squash(p.name);
      var bare = name.replace(/\d+$/, "");
      if (name.length > 4 && all.indexOf(bare) >= 0) return true;
      return words.some(function (w) { return w === name || (name.length > 4 && alike(squash(w), bare)); });
    }).sort(function (a, b) { return b.name.length - a.name.length; })[0] || null;
  }
  // Projects whose description shares the question's own words ("the tree service one").
  // Words that many projects share count for less.
  function described(text, projects) {
    var asked = telling(text);
    var scored = projects.map(function (p) {
      var has = telling(p.text);
      var points = asked.reduce(function (sum, w) {
        if (!has.some(function (h) { return alike(w, h); })) return sum;
        var shared = projects.filter(function (o) { return telling(o.text).some(function (h) { return alike(w, h); }); }).length;
        return sum + 1 / shared;
      }, 0);
      return { p: p, points: points };
    }).filter(function (s) { return s.points >= 0.5; }).sort(function (a, b) { return b.points - a.points; });
    return scored.length ? scored.filter(function (s) { return s.points === scored[0].points; }).map(function (s) { return s.p; }) : [];
  }

  // ----- Answers -----

  function list(items) {
    if (items.length < 2) return items.join("");
    return items.slice(0, -1).join(", ") + " and " + items[items.length - 1];
  }
  function sentence(t) { return /[.!?…]$/.test(t) ? t : t + "."; }
  function reply(kind, topic, parts) { return { kind: kind, topic: topic, parts: parts }; }
  // "open" means nothing matched at all, rather than something the site plainly doesn't say.
  function unknown(why) {
    var r = reply("unknown", null, [(why || "I don't know that one: I only know what's on this site.") + " The best way to find out is to ask: ", MAIL, "."]);
    r.open = !why;
    return r;
  }
  function refuse(why) {
    return reply("refuse", null, [why + " I can tell you about the projects, the tools, the activity graph or how to get in touch."]);
  }
  function about(q, f) {
    var row = (f.about || []).filter(function (r) { return q.test(r.q); })[0];
    return row ? row.a : "";
  }
  function strength(q, f) {
    return (f.strengths || []).filter(function (s) { return q.test(s.title + " " + s.text); })[0];
  }
  // Where to see a project. Private client work has a site but no code to link to.
  function links(p) {
    var site = p.site ? [{ text: "Visit the site", href: p.site }] : [];
    if (!p.code) return site.concat(site.length ? [". "] : [], ["The code is private."]);
    return site.concat(site.length ? [" or "] : [], [{ text: p.site ? "read the code" : "Read the code", href: p.code }, "."]);
  }
  function project(p, f) {
    var parts = [p.name + ": " + sentence(p.text)];
    var count = (f.commits || []).filter(function (c) { return c.name === p.name; })[0];
    parts[0] += " " + p.language + ", updated " + p.updated + (count ? ", " + count.count + " this year" : "") + ". ";
    return reply("answer", "work", parts.concat(links(p)));
  }
  function names(projects) { return list(projects.map(function (p) { return p.name; })); }

  // The tools a question names: { have: [...], not: [...] }, by whether they're on the site.
  function toolsIn(words, f) {
    var said = f.tools.map(function (t) { return t.toLowerCase(); });
    var range = strength(/stack/i, f);
    var also = range ? range.text.match(/[A-Za-z]+(?:\+\+)?/g) || [] : [];
    var found = { have: [], not: [] };
    var add = function (to, name) { if (to.indexOf(name) < 0) to.push(name); };
    // Some names are ordinary words too, so they only count beside a word about skills.
    var skill = words.some(function (o) { return /^(know|use|used|using|with|in|language|languages|write|written|experience|projects?)$/.test(o); });
    words.forEach(function (word) {
      if (/^(go|next|fly|git|c|spring|express|unity|swift|dart)$/.test(word) && !skill) return;
      var w = SAME_TOOL[word] || word;
      var at = said.indexOf(w);
      if (at < 0 && w.length >= 5 && OTHER_TOOLS.indexOf(w) < 0) at = said.findIndex(function (t) { return alike(w, t); });
      if (at >= 0) return add(found.have, f.tools[at]);
      var other = (w === "lua" || w === "c++") && also.filter(function (t) { return t.toLowerCase() === w; })[0];
      if (other) return add(found.have, other);
      if (OTHER_TOOLS.indexOf(w) >= 0) add(found.not, w);
    });
    return found.have.length || found.not.length ? found : null;
  }
  function toolAnswer(found, f) {
    var yes = "";
    if (found.have.length) {
      var in_ = f.projects.filter(function (p) {
        var uses = wordsOf(p.text.toLowerCase()).concat(p.language.toLowerCase());
        return found.have.some(function (t) { return uses.indexOf(t.toLowerCase()) >= 0; });
      });
      yes = "Yes, " + list(found.have) + (found.have.length > 1 ? " are" : " is") + " among the tools I work with." +
        (in_.length ? " Projects that mention " + (found.have.length > 1 ? "them" : "it") + ": " + names(in_) + "." : "");
    }
    if (!found.not.length) return reply("answer", "tools", [yes]);
    // The names here are from OTHER_TOOLS, not copied from the question.
    return reply(yes ? "answer" : "unknown", "tools", [(yes ? yes + " " : "") + list(found.not) + (found.not.length > 1 ? " aren't" : " isn't") +
      " on this site's list." + (yes ? "" : " What is: " + list(f.tools) + ".") + " If it matters for your project, ask: ", MAIL, "."]);
  }

  var ANSWERS = {
    contact: function (f) {
      var out = ["Email is best: ", MAIL, "."];
      if (f.links.github) out.push(" I'm also on ", { text: "GitHub", href: f.links.github });
      if (f.links.linkedin) out.push(", ", { text: "LinkedIn", href: f.links.linkedin });
      if (f.links.discord) out.push(" and ", { text: "Discord", href: f.links.discord });
      return out.length > 3 ? out.concat(".") : out;
    },
    hire: function (f) {
      var open = /open to work/i.test(f.status || "");
      return [(open ? "Yes, I'm open to work right now. " : "This site doesn't say right now. ") +
        (open ? teamwork(f) : "") + "Email me: ", MAIL, "."];
    },
    work: function (f) {
      return [f.projects.length + " projects, newest first: " + names(f.projects) + ". Ask me about any of them by name."];
    },
    clients: function (f) {
      var s = strength(/client|real people/i, f);
      return s && [s.title + " " + s.text];
    },
    latest: function (f) {
      var p = f.projects[0];
      return p && ["The most recently updated is " + p.name + " (" + p.updated + "): " + sentence(p.text) + " "].concat(links(p));
    },
    busiest: function (f) {
      var c = f.commits || [];
      return c.length ? ["By commits this year: " + list(c.map(function (x) { return x.name + " (" + x.count + ")"; })) + ". The activity page has them month by month, and a 3D network of what each project is made with."] : null;
    },
    tools: function (f) { return f.tools.length ? ["The tools I work with: " + list(f.tools) + "."] : null; },
    activity: function (f) { return f.year ? [sentence(f.year) + " The graph has a square for every day, straight from GitHub."] : null; },
    strengths: function (f) {
      return f.strengths.length ? ["What I bring: " +
        f.strengths.map(function (s) { return s.title; }).join(" ")] : null;
    },
    better: function (f) { var a = about(/better/i, f); return a && [a]; },
    about: function (f) {
      var who = about(/who/i, f), what = about(/build/i, f);
      return who && [who + (what ? " " + what : "")];
    },
    built: function (f) {
      var me = f.projects.filter(function (p) { return /this site/i.test(p.text); })[0];
      return me && [sentence(me.text) + " ", { text: "Read the code", href: me.code }, "."];
    },
    security: function (f) { var s = strength(/safe|security|firewall/i, f); return s && [s.title + " " + s.text]; },
    github: function (f) { return f.links.github && ["All my public code is on ", { text: "GitHub", href: f.links.github }, "."]; },
    linkedin: function (f) { return f.links.linkedin && ["Here you go: ", { text: "coding_squrl on LinkedIn", href: f.links.linkedin }, "."]; },
    discord: function (f) { return f.links.discord && ["Here you go: ", { text: "message me on Discord", href: f.links.discord }, "."]; },
    coffee: function (f) { return f.links.coffee && ["That's kind. ", { text: "Buy me a coffee", href: f.links.coffee }, "."]; },
    self: function () { return ["I'm a small script, not a person or an AI model. I look up answers in this site's own pages, so if it isn't on the site, I don't know it."]; },
    hello: function () { return ["Hi! Ask me about the projects, the tools, whether I'm open to work, or how to get in touch."]; },
    thanks: function () { return ["Any time. If you'd like to talk, email me: ", MAIL, "."]; },
    help: function () { return ["You can ask what I've built, about a project by name, which tools I use, how active I've been, whether I'm open to work, or how to reach me."]; }
  };
  // "I love building on a team.", out of the answer to "Want to work together?".
  function teamwork(f) {
    var t = about(/together/i, f).replace(/^Always\.\s*/, "").replace(/\s*Get in touch\.?\s*$/i, "");
    return t ? t + " " : "";
  }

  // Which topic's section on the site goes with an answer (motion.js can take you there).
  var PLACE = { contact: "contact", hire: "contact", work: "work", clients: "strengths", latest: "work", busiest: "activity",
    tools: "tools", activity: "activity", strengths: "strengths", better: "about", about: "about", built: "work", security: "strengths" };

  /** Answers a question from the facts. Gives { kind, topic, parts }:
   *  kind is "answer", "unknown" or "refuse"; topic is a part of the site, or null. */
  function answer(question, facts) {
    var f = facts || {};
    f = { status: f.status || "", about: f.about || [], strengths: f.strengths || [], projects: f.projects || [],
      tools: f.tools || [], year: f.year || "", commits: f.commits || [], links: f.links || {} };
    var text = clean(question);
    var words = wordsOf(text);
    // The tricks are looked for in the raw question too, in case stripping the tags hid one.
    var raw = String(question == null ? "" : question).toLowerCase().slice(0, MAX * 5);
    var has = function (list) { return list.some(function (re) { return re.test(text) || re.test(raw); }); };

    if (has(TRICKS)) return refuse("I can't help with that one: I only answer questions about coding_squrl's work.");
    if (HARM.test(text)) return refuse("I can't help with that.");
    if (!words.length) return reply("answer", null, ANSWERS.help());

    var p = named(text, words, f.projects);
    if (!p && has(OFFTOPIC)) return refuse("That's outside what I do here.");
    if (NAME_Q.test(text)) return reply("answer", "about", [WHO]);
    if (TOWN_Q.test(text) && !/\b(address|street|zip|postcode)\b/.test(text)) return reply("answer", "about", ["I'm in " + TOWN + ". To talk, email me: ", MAIL, "."]);
    for (var i = 0; i < NOT_SAID.length; i++) if (NOT_SAID[i][0].test(text)) return unknown(NOT_SAID[i][1]);

    // "What's in your portfolio?" means all of it, not the repo that happens to have that name.
    if (p && p.name === "portfolio" && !/\b(site|repo|repository|code|project)\b/.test(text)) p = null;
    if (p) return project(p, f);

    if (/\b(resume|cv|curriculum vitae)\b/.test(text)) {
      return reply("answer", null, ["It's here: ", { text: "coding_squrl's resume", href: "resume" }, ". There's a PDF to download too."]);
    }

    var tool = toolsIn(words, f);
    if (tool) return toolAnswer(tool, f);

    var phrase = PHRASES.filter(function (r) { return r[0].test(text); })[0];
    var ranked = phrase ? [{ topic: phrase[1], score: 9 }] : Object.keys(TOPICS).map(function (t) { return { topic: t, score: score(words, t) }; })
      .sort(function (a, b) { return b.score - a.score; });
    var best = ranked[0];

    // "The tree service one": a description match beats a vague topic, not a clear one.
    if (!phrase && (best.score < 3 || best.topic === "work" || best.topic === "about")) {
      var found = described(text, f.projects);
      if (found.length === 1) return project(found[0], f);
      if (found.length > 1 && found.length < f.projects.length) {
        return reply("answer", "work", ["That could be " + names(found) + ". Ask me about one by name."]);
      }
    }
    if (best.score < 2) return unknown();
    var parts = ANSWERS[best.topic](f);
    return parts ? reply("answer", PLACE[best.topic] || null, parts) : unknown();
  }

  /** Reads the facts off the site's pages: { home, work, activity, contact }, each a document
   *  (or missing, if it couldn't be loaded). */
  function read(pages) {
    var all = function (page, sel) { return pages[page] ? Array.prototype.slice.call(pages[page].querySelectorAll(sel)) : []; };
    var say = function (el) { return el ? el.textContent.replace(/\s+/g, " ").trim() : ""; };
    var link = function (start) {
      var a = all("contact", 'a[href^="' + start + '"]')[0] || all("home", 'a[href^="' + start + '"]')[0];
      return a ? a.getAttribute("href") : "";
    };
    return {
      status: say(all("home", ".hero-status")[0]),
      about: all("home", "#about .qa-item").map(function (r) { return { q: say(r.querySelector("dt")), a: say(r.querySelector("dd")) }; }),
      strengths: all("home", ".strength").map(function (s) { return { title: say(s.querySelector("h3")), text: say(s.querySelector("p:not(.card-label)")) }; }),
      projects: all("work", "#work .card").map(function (c) {
        var label = say(c.querySelector(".card-label")).split(" · Updated ");
        var out = { name: say(c.querySelector("h3")), language: label[0], updated: label[1] || "",
          text: say(c.querySelector("p:not(.card-label):not(.card-links)")), code: "", site: "" };
        Array.prototype.forEach.call(c.querySelectorAll(".card-links a"), function (a) {
          var href = a.getAttribute("href");
          if (!/^https?:\/\//.test(href)) return;
          if (/visit/i.test(a.textContent)) out.site = href; else out.code = href;
        });
        return out;
      }),
      tools: all("activity", ".chips li").map(say),
      year: say(all("activity", ".github-panel figcaption")[0]),
      commits: all("activity", ".projects-key li").map(function (li) {
        var name = say(li.querySelector("b"));
        return { name: name, count: say(li).slice(name.length).trim() };
      }),
      links: { github: link("https://github.com/"), linkedin: link("https://www.linkedin.com/"),
        discord: link("https://discord.com/"), coffee: link("https://buymeacoffee.com/") }
    };
  }

  return { answer: answer, read: read, MAX: MAX };
});
