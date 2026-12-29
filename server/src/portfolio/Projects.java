package portfolio;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Builds the Work section's project cards from GitHub.
 *
 * Every public repo on the account that isn't a fork, archived or in SKIP gets a card,
 * newest first. So does the client work in PRIVATE, whose repos GitHub doesn't list. The cards go between these two comments in index.html (the
 * newest three) and work.html (all of them),
 * replacing whatever was there before:
 *
 *     <!-- GITHUB-PROJECTS -->
 *     <!-- /GITHUB-PROJECTS -->
 *
 * The web server (Server.java) does this while it runs, so the live site is
 * always current. Whatever cards are saved in those files are the backup it
 * shows if GitHub can't be reached. Refresh.java updates that backup.
 */
final class Projects {
    private Projects() {}

    static final String USER = "codingsqurl";
    // Repos that never get a card, even when public: proposals for businesses and a store
    // preview (not finished projects), a repo with nothing in it yet (morningpourcoffee-site),
    // and a joke page for a friend (cup). Add a repo's name here to keep it off the site.
    static final Set<String> SKIP =
            Set.of("proposals", "stash-and-ship-preview", "morningpourcoffee-site", "cup");
    // Client work whose repo is private. GitHub no longer lists it, so its card is written here,
    // with no link to the code (it would be a 404). pushed_at sets its place and its month.
    static final List<Map<String, Object>> PRIVATE = List.of(Map.of(
            "name", "Woodchuckers", "private", true, "language", "TypeScript",
            "pushed_at", "2026-07-24T01:31:37Z", "homepage", "https://woodchuckertrees.com",
            "description", "Marketing site and gated staff portal for a Colorado Springs tree service. A Next.js "
                    + "port of the original Go server, running on the same SQLite database."));
    // What a card says instead of the repo's description on GitHub, for when that's out of
    // date. Fix the description there, then take the line out of here.
    static final Map<String, String> SAY_INSTEAD = Map.of(
            "EandE", "Site for E&E, a Colorado Springs electrician and property maintenance crew: a page for "
                    + "every service and town, a tap-to-call bar on phones, and a small Java server of its own.");
    // At most this many cards, so the work page can't grow without end.
    static final int MAX_CARDS = 24;

    // The home page shows only the newest few; the work page shows them all. Two from GitHub,
    // because the first spot on the home page is a hand-written entry (see index.html).
    static final int HOME_CARDS = 2;
    // Repos that stay on the work page but never go in the home page's Latest work: a card
    // about this site doesn't show visitors much, so that spot goes to other work.
    static final Set<String> NOT_ON_HOME = Set.of("portfolio");

    static final String START = "<!-- GITHUB-PROJECTS -->";
    static final String END = "<!-- /GITHUB-PROJECTS -->";
    static final Pattern PATTERN = Pattern.compile(Pattern.quote(START) + ".*?" + Pattern.quote(END), Pattern.DOTALL);

    static final HttpClient HTTP = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(10))
            .followRedirects(HttpClient.Redirect.NORMAL)
            .build();

    @SuppressWarnings("unchecked")
    static List<Map<String, Object>> fetchRepos() throws Exception {
        HttpRequest.Builder request = HttpRequest.newBuilder(
                        URI.create("https://api.github.com/users/" + USER + "/repos?type=owner&per_page=100"))
                .timeout(Duration.ofSeconds(10))
                .header("Accept", "application/vnd.github+json")
                .header("User-Agent", USER + "-portfolio");
        // A token is optional, but without one GitHub allows only 60 requests an hour.
        String token = System.getenv("GITHUB_TOKEN");
        if (token != null && !token.isEmpty()) {
            request.header("Authorization", "Bearer " + token);
        }
        HttpResponse<String> response = HTTP.send(request.build(), HttpResponse.BodyHandlers.ofString());
        if (response.statusCode() != 200) {
            throw new IllegalStateException("GitHub answered " + response.statusCode());
        }
        return withPrivate(parseRepos(response.body()));
    }

    /** Picks the repos that get a card out of GitHub's JSON, newest first. Separate from
     *  fetchRepos so the tests can feed it sample JSON without calling GitHub. */
    @SuppressWarnings("unchecked")
    static List<Map<String, Object>> parseRepos(String json) {
        List<Map<String, Object>> repos = new ArrayList<>();
        for (Object item : (List<Object>) Json.parse(json)) {
            Map<String, Object> repo = (Map<String, Object>) item;
            if (!isTrue(repo.get("private")) && !isTrue(repo.get("fork")) && !isTrue(repo.get("archived"))
                    && !SKIP.contains(repo.get("name"))) {
                repos.add(repo);
            }
        }
        repos.sort((a, b) -> text(b, "pushed_at").compareTo(text(a, "pushed_at")));
        // Newest first, so if there are ever too many, it's the oldest that go.
        return repos.size() > MAX_CARDS ? repos.subList(0, MAX_CARDS) : repos;
    }

    /** GitHub's repos plus the private client work, newest first. If that makes too many, it's
     *  the oldest of GitHub's that go, never the client work. */
    static List<Map<String, Object>> withPrivate(List<Map<String, Object>> repos) {
        List<Map<String, Object>> all = new ArrayList<>(
                repos.subList(0, Math.min(repos.size(), MAX_CARDS - PRIVATE.size())));
        all.addAll(PRIVATE);
        all.sort((a, b) -> text(b, "pushed_at").compareTo(text(a, "pushed_at")));
        return all;
    }

    static String card(Map<String, Object> repo) {
        // Everything from GitHub is escaped, so a description can't inject HTML into the page.
        String rawLanguage = text(repo, "language");
        String name = Html.escape(text(repo, "name"));
        String language = Html.escape(rawLanguage.isEmpty() ? "Code" : rawLanguage);
        String updated = LocalDate.parse(text(repo, "pushed_at").substring(0, 10))
                .format(DateTimeFormatter.ofPattern("MMM yyyy", Locale.ENGLISH));
        String rawDescription = SAY_INSTEAD.getOrDefault(text(repo, "name"), text(repo, "description"));
        String description = Html.escape(rawDescription.isEmpty()
                ? (rawLanguage.isEmpty() ? "A code project." : "A project in " + rawLanguage + ".")
                : rawDescription);

        // Every card's links say the same thing, so each also names its project, in words only
        // screen readers get. When they list a page's links, you can tell which one is which.
        String which = "<span class=\"visually-hidden\"> for " + name + "</span>";
        String links = isTrue(repo.get("private")) ? "<span>Private client code</span>"
                : "<a href=\"" + Html.escape(text(repo, "html_url")) + "\">View code" + which + " →</a>";
        String homepage = text(repo, "homepage");
        if (!homepage.isEmpty()) {
            links = "<a href=\"" + Html.escape(homepage) + "\">Visit site" + which + " →</a> " + links;
        }

        return "            <article class=\"card\">\n"
                + "              <p class=\"card-label\">" + language + " · Updated " + updated + "</p>\n"
                + "              <h3>" + name + "</h3>\n"
                + "              <p>" + description + "</p>\n"
                + "              <p class=\"card-links\">" + links + "</p>\n"
                + "            </article>\n";
    }

    static boolean hasMarkers(String page) {
        return PATTERN.matcher(page).find();
    }

    /** Returns the page with the cards between the markers swapped for fresh ones. */
    static String insertCards(String page, List<Map<String, Object>> repos) {
        StringBuilder cards = new StringBuilder("\n");
        for (Map<String, Object> repo : repos) {
            cards.append(card(repo));
        }
        // Line up the closing marker with the opening one.
        cards.append("            ");
        return PATTERN.matcher(page).replaceAll(Matcher.quoteReplacement(START + cards + END));
    }

    /** The home page's cards: the newest few that have a description on GitHub, since a card
     *  without one doesn't tell a visitor anything, leaving out the ones in NOT_ON_HOME. */
    static List<Map<String, Object>> newest(List<Map<String, Object>> repos) {
        return repos.stream().filter(repo -> !text(repo, "description").isBlank())
                .filter(repo -> !NOT_ON_HOME.contains(text(repo, "name"))).limit(HOME_CARDS).toList();
    }

    private static boolean isTrue(Object value) {
        return Boolean.TRUE.equals(value);
    }

    /** A field as text, with a missing or null field as "". */
    private static String text(Map<String, Object> repo, String field) {
        Object value = repo.get(field);
        return value == null ? "" : value.toString();
    }
}
