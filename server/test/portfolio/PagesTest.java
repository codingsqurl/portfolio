package portfolio;

import static portfolio.Check.contains;
import static portfolio.Check.equal;
import static portfolio.Check.isTrue;
import static portfolio.Check.section;
import static portfolio.Check.test;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Map;

/** The site's pages: what's on each, the tabs, and the frame they all share. */
final class PagesTest {
    private PagesTest() {}

    static void run() {
        section("Pages");

        test("every page loads, with its own title, summary and official address", () -> {
            var titles = new java.util.HashSet<String>();
            var summaries = new java.util.HashSet<String>();
            for (String path : Server.PAGES.keySet()) {
                Client.Reply reply = Client.get(path);
                equal(200, reply.status());
                contains(reply.text(), "<link rel=\"canonical\" href=\"https://codingsqurl.com" + path + "\">");
                contains(reply.text(), "property=\"og:url\" content=\"https://codingsqurl.com" + path + "\"");
                titles.add(between(reply.text(), "<title>", "</title>"));
                summaries.add(between(reply.text(), "<meta name=\"description\" content=\"", "\">"));
            }
            equal(Server.PAGES.size(), titles.size());
            equal(Server.PAGES.size(), summaries.size());
        });

        test("each page has the sections that belong on it, and one main heading", () -> {
            Map<String, List<String>> sections = Map.of(
                    "/", List.of("about", "strengths", "work"),
                    "/work", List.of("case-studies", "work", "contact"),
                    "/activity", List.of("activity"),
                    "/resume", List.of("resume"),
                    "/contact", List.of("contact"));
            for (var page : sections.entrySet()) {
                String html = Client.get(page.getKey()).text();
                for (String id : page.getValue()) isTrue(html.matches("(?s).*<section class=\"band [a-z-]+\" id=\"" + id + "\">.*"), page.getKey() + " has " + id);
                equal(2, html.split("<h1", -1).length);
            }
        });

        test("each page's own tab is marked as the open one, and only that tab", () -> {
            for (String path : Server.PAGES.keySet()) {
                String tabs = between(Client.get(path).text(), "<ul class=\"nav-links\">", "</ul>");
                String href = path.equals("/") ? "./" : path.substring(1);
                contains(tabs, "<a href=\"" + href + "\" aria-current=\"page\">");
                equal(2, tabs.split("aria-current", -1).length);
            }
        });

        test("every link from one page to another goes somewhere", () -> {
            for (String file : List.of("index.html", "work.html", "activity.html", "resume.html", "contact.html", "terminal.html")) {
                var links = java.util.regex.Pattern.compile("<a [^>]*href=\"([^\"]+)\"").matcher(Files.readString(Path.of(file)));
                while (links.find()) {
                    String href = links.group(1);
                    if (href.contains(":") || href.equals("#")) continue; // another site, an email, or a button
                    String[] parts = href.split("#", 2);
                    String path = parts[0].isEmpty() ? null : "/" + parts[0].replace("./", "");
                    String html = path == null ? Files.readString(Path.of(file)) : Client.get(path).text();
                    isTrue(!html.contains("<title>Page not found"), file + " links to " + href);
                    // terminal#run isn't a place on the page: it tells motion.js to skip the intro.
                    if (parts.length == 2 && !href.equals("terminal#run")) contains(html, "id=\"" + parts[1] + "\"");
                }
            }
        });

        test("headings never skip a level, so screen readers get a proper outline", () -> {
            for (String path : Server.PAGES.keySet()) {
                var headings = java.util.regex.Pattern.compile("<h([1-6])[ >]").matcher(Client.get(path).text());
                int last = 0;
                while (headings.find()) {
                    int level = Integer.parseInt(headings.group(1));
                    isTrue(level <= last + 1, path + ": h" + last + " is followed by h" + level);
                    last = level;
                }
            }
        });

        test("both colour schemes set every colour, and nothing else sets one", () -> {
            String css = Files.readString(Path.of("style.css"));
            String quiet = between(css, ":root[data-colorscheme=\"quiet\"] {", "\n}");
            String rasta = between(css, "/* ----- The palette", "\n}");
            var names = colours(rasta);
            // My name keeps its own three in both. The rest of these are made from other colours.
            names.removeAll(List.of("--rasta-green", "--rasta-gold", "--rasta-red", "--grad-brand", "--text", "--text-muted", "--c-line", "--c-glow"));
            isTrue(names.size() > 50, "found the colours");
            equal(names, colours(quiet));
            // The scripts can only read colours written like #1fb954.
            isTrue(quiet.replaceAll("(?s)/\\*.*?\\*/", "").strip().matches("(?s)(--[a-z0-9-]+: #[0-9a-f]{6};\\s*)+"), "quiet's colours are all like #1fb954");
        });

        test("theme.js gives the phone browser's bar the top bar's colour, in both schemes", () -> {
            String css = Files.readString(Path.of("style.css"));
            String theme = Files.readString(Path.of("theme.js"));
            String rasta = between(between(css, "/* ----- The palette", "\n}"), "--nv-pane: ", ";");
            String quiet = between(between(css, ":root[data-colorscheme=\"quiet\"] {", "\n}"), "--nv-pane: ", ";");
            contains(theme, "{ rasta: \"" + rasta + "\", quiet: \"" + quiet + "\" }");
            for (String file : List.of("index.html", "work.html", "activity.html", "resume.html", "contact.html", "terminal.html", "404.html", "500.html")) {
                contains(Files.readString(Path.of(file)), "<meta name=\"theme-color\" content=\"" + rasta + "\">");
            }
        });

        // Each page is a complete file, so the frame round it is written out in all five.
        test("the frame is the same on every page", () -> {
            String home = frame("index.html");
            for (String file : List.of("work.html", "activity.html", "resume.html", "contact.html")) equal(home, frame(file));
        });

        test("only the README has the terminal along the bottom, and every page can open :terminal", () -> {
            for (String path : Server.PAGES.keySet()) {
                String html = Client.get(path).text();
                html = html.substring(html.indexOf("</style>")); // the styles name these too
                equal(path.equals("/"), html.contains("class=\"term-pane\""));
                equal(path.equals("/"), html.contains("data-sheet=\"term\""));
                contains(html, "<a class=\"tabline-out\" href=\"terminal\">");
                contains(html, "<a class=\"ll-link ll-terminal\" href=\"terminal\">");
            }
            contains(Client.get("/terminal").text(), "class=\"term-pane\"");
        });

        test("the home page shows only the newest projects, and the work page shows them all", () -> {
            var json = new StringBuilder("[");
            for (int i = 1; i <= 5; i++) {
                json.append(i > 1 ? "," : "").append("{\"name\": \"r").append(i)
                        .append("\", \"html_url\": \"https://x.example\", \"description\": \"").append(i == 4 ? "" : "Something").append("\", \"pushed_at\": \"2026-01-0").append(i).append("T00:00:00Z\"}");
            }
            var repos = Projects.parseRepos(json.append("]").toString());
            String empty = Projects.START + Projects.END;
            equal(Projects.HOME_CARDS + 1, Server.withCards("index.html", empty, repos).split("<article", -1).length);
            contains(Server.withCards("index.html", empty, repos), "<h3>r5</h3>");
            // r4 has no description, so it's only on the work page.
            isTrue(!Server.withCards("index.html", empty, repos).contains("<h3>r4</h3>"), "r4 isn't on the home page");
            equal(6, Server.withCards("work.html", empty, repos).split("<article", -1).length);
        });

        test("this site's own repo stays off the home page, but not off the work page", () -> {
            String json = "[{\"name\": \"portfolio\", \"description\": \"This site\", \"html_url\": \"https://x.example\", \"pushed_at\": \"2026-01-09T00:00:00Z\"},"
                    + "{\"name\": \"r1\", \"description\": \"Something\", \"html_url\": \"https://x.example\", \"pushed_at\": \"2026-01-01T00:00:00Z\"}]";
            var repos = Projects.parseRepos(json);
            String empty = Projects.START + Projects.END;
            isTrue(!Server.withCards("index.html", empty, repos).contains("<h3>portfolio</h3>"), "portfolio is on the home page");
            contains(Server.withCards("index.html", empty, repos), "<h3>r1</h3>");
            contains(Server.withCards("work.html", empty, repos), "<h3>portfolio</h3>");
        });

        test("the home page starts with Quiet Professional, and a refresh can't replace it", () -> {
            String home = Client.get("/").text();
            String latest = between(home, "id=\"work\"", "</section>");
            String entry = between(latest, "<article class=\"card card-feature\"", "</article>");
            isTrue(latest.indexOf("card-feature") < latest.indexOf("<article class=\"card\">"), "it comes first");
            contains(entry, "<h3 id=\"qp-name\">Quiet Professional</h3>");
            contains(entry, "Private project, in progress");
            // It sits outside the markers, so the cards from GitHub are swapped in round it.
            String page = Files.readString(Path.of("index.html"));
            String withFresh = Projects.insertCards(page, List.of());
            contains(withFresh, "<h3 id=\"qp-name\">Quiet Professional</h3>");
            // Its repo is private: no link of any kind, only words and screenshots.
            isTrue(!entry.contains("<a "), "the entry has a link in it");
            String[] pictures = entry.split("<img ", -1);
            equal(4, pictures.length); // what's before the first, then three
            for (int i = 1; i < pictures.length; i++) {
                String img = pictures[i].substring(0, pictures[i].indexOf('>'));
                for (String part : List.of(" width=\"", " height=\"", " loading=\"lazy\"", " alt=\"")) contains(img, part);
                String picture = between(img, "src=\"", "\"");
                Client.Reply reply = Client.get("/" + picture);
                equal(200, reply.status());
                equal("image/webp", reply.header("Content-Type"));
                isTrue(Files.size(Path.of(picture)) < 150_000, picture + " is over 150 KB");
            }
        });

        test("the private game's repo is never linked anywhere a visitor can reach", () -> {
            var reachable = new java.util.ArrayList<String>(Server.PAGES.values());
            reachable.addAll(List.of("terminal.html", "404.html", "500.html", "sitemap.xml", "robots.txt", "site.webmanifest", "brain.js", "motion.js"));
            for (String file : reachable) {
                // Any GitHub address with the game's name in it, however it's written.
                isTrue(!java.util.regex.Pattern.compile("github\\.com/[^\"'\\s<>]*quiet", java.util.regex.Pattern.CASE_INSENSITIVE)
                        .matcher(Files.readString(Path.of(file))).find(), file + " links to the game's private repo");
            }
        });

        test("client proposals and previews never get a card", () -> {
            String json = "[{\"name\": \"proposals\", \"pushed_at\": \"2026-01-01T00:00:00Z\"},"
                    + "{\"name\": \"stash-and-ship-preview\", \"pushed_at\": \"2026-01-01T00:00:00Z\"}]";
            equal(0, Projects.parseRepos(json).size());
        });

        test("testimonials only show when there's a real quote in them", () -> {
            String page = Minify.html(Files.readString(Path.of("index.html"))); // without the example in the comment
            String section = between(page, "id=\"testimonials\"", "</section>");
            equal(section.contains("<blockquote>"), !section.startsWith(" hidden>"));
        });

        test("each case study has its problem, role, decisions, result and picture", () -> {
            String[] cases = Client.get("/work").text().split("<article class=\"case\"");
            equal(4, cases.length); // what's before the first one, then three
            for (int i = 1; i < cases.length; i++) {
                for (String part : List.of("The problem", "My role", "Decisions", "The result")) contains(cases[i], "<dt>" + part + "</dt>");
                String picture = between(cases[i], "src=\"", "\"");
                equal("image/webp", Client.get("/" + picture).header("Content-Type"));
            }
        });

        test("notes to myself never reach a visitor", () -> {
            for (String path : Server.PAGES.keySet()) isTrue(!Client.get(path).text().contains("TODO"), path + " has a TODO in it");
        });

        test("the container gets every page and public file", () -> {
            String dockerfile = Files.readString(Path.of("Dockerfile"));
            for (String file : Server.PAGES.values()) contains(dockerfile, " " + file + " ");
            for (String file : List.of("terminal.html", "404.html", "500.html")) contains(dockerfile, " " + file + " ");
            for (String file : Server.PUBLIC_FILES.keySet()) contains(dockerfile, " " + file + " ");
        });
    }

    /** The parts every page repeats: the tabs, the footer, and everything from the links
     *  pane down. The two things that should differ (which tab is open, and the file name
     *  in the statusline) are taken out first. */
    private static String frame(String file) throws Exception {
        String page = Files.readString(Path.of(file));
        return between(page, "<meta name=\"agent-endpoint\"", ">")
                + between(page, "<nav class=\"site-nav", "</nav>").replace(" aria-current=\"page\"", "")
                + between(page, "<footer", "</footer>")
                + page.substring(page.indexOf("<nav class=\"links-pane\""))
                        .replaceAll("(class=\"ll-file\"[^>]*>)[^<]*", "$1")
                        // Only the README has the terminal, so only it has the button for it,
                        // and its comments say where the panes sit.
                        .replaceAll(" *<button [^>]*data-sheet=\"term\".*\n", "")
                        .replaceAll("(?s)<!--.*?-->", "");
    }

    private static String between(String text, String start, String end) {
        int from = text.indexOf(start);
        isTrue(from >= 0, "found " + start);
        return text.substring(from + start.length(), text.indexOf(end, from + start.length()));
    }

    /** The names of the colours a block of styles sets. */
    private static java.util.Set<String> colours(String block) {
        var names = new java.util.TreeSet<String>();
        var found = java.util.regex.Pattern.compile("(?m)^  (--[a-z0-9-]+):").matcher(block);
        while (found.find()) names.add(found.group(1));
        return names;
    }
}
