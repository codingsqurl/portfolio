package portfolio;

import static portfolio.Check.contains;
import static portfolio.Check.equal;
import static portfolio.Check.isTrue;
import static portfolio.Check.lacks;
import static portfolio.Check.section;
import static portfolio.Check.test;

import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Set;

/** The network of my projects: what's read from GitHub, and the list it's drawn from. */
final class NetworkTest {
    private NetworkTest() {}

    // One full project, one with nothing in it, and the ones that must stay off the page.
    private static final String USER = """
            {"repositories": {"nodes": [
              {"name": "shop", "url": "x", "isPrivate": false, "isFork": false, "isArchived": false,
               "languages": {"nodes": [{"name": "TypeScript"}, {"name": "Dockerfile"}]},
               "repositoryTopics": {"nodes": [{"topic": {"name": "nextjs"}}, {"topic": {"name": "typescript"}}, {"topic": {"name": "small-business"}}]},
               "defaultBranchRef": {"target": {"history": {"totalCount": 1234}}},
               "packages": {"text": "{\\"dependencies\\": {\\"next\\": \\"15\\", \\"left-pad\\": \\"1\\"}, \\"devDependencies\\": {\\"tailwindcss\\": \\"4\\"}}"},
               "fly": {"byteSize": 10}},
              {"name": "empty", "isPrivate": false, "languages": null, "defaultBranchRef": null, "packages": null, "fly": null},
              {"name": "broken", "isPrivate": false, "packages": {"text": "{not json"}},
              {"name": "secret", "isPrivate": true},
              {"name": "unsaid"},
              {"name": "copied", "isPrivate": false, "isFork": true},
              {"name": "old", "isPrivate": false, "isArchived": true},
              {"name": "proposals", "isPrivate": false}]}}
            """;

    @SuppressWarnings("unchecked")
    private static List<Network.Node> sample() {
        return Network.parse((Map<String, Object>) Json.parse(USER));
    }

    static void run() {
        section("Project network");

        test("reads each project's commits, languages, tools and topics, with no doubles", () -> {
            Network.Node shop = sample().get(0);
            equal(1234, shop.commits());
            equal(Set.of("TypeScript"), shop.languages());
            equal(Set.of("Docker", "Next.js", "Tailwind", "Fly.io"), shop.tools());
            equal(Set.of("small-business"), shop.topics());
        });

        test("private, forked, archived and skipped projects stay out, and bare or broken ones don't break it", () -> {
            equal(List.of("shop", "empty", "broken"), sample().stream().map(Network.Node::name).toList());
        });

        test("the middle is a link to Discord that opens in a new tab, and comes first", () -> {
            String html = Network.html(sample());
            contains(html, "<a class=\"network-hub\" href=\"" + Network.discord() + "\" target=\"_blank\" rel=\"noopener\">");
            isTrue(html.indexOf("network-hub") < html.indexOf(">shop<"), "the hub is first");
            isTrue(Network.discord().startsWith("https://"), "a real address, even before DISCORD_URL is filled in");
        });

        test("each project links to its GitHub page and says what it uses", () -> {
            String html = Network.html(sample());
            contains(html, "href=\"https://github.com/" + Projects.USER + "/shop\" target=\"_blank\" rel=\"noopener\" data-commits=\"1234\"");
            contains(html, "data-tools=\"Docker|Next.js|Tailwind|Fly.io\"");
            contains(html, ", 1,234 commits on main, TypeScript, Docker, Next.js, Tailwind, Fly.io, small-business");
        });

        test("names from GitHub are escaped", () -> {
            String html = Network.html(List.of(new Network.Node("<b>x", "https://x.example/\"", 1, Set.of("<i>"), Set.of(), Set.of("\"y"))));
            lacks(html, "<b>");
            lacks(html, "<i>");
            lacks(html, "\"y");
        });

        test("the switch only shows when there are two views, and each works without the other", () -> {
            var month = List.of(new Contributions.Project("shop", new int[] {3, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0}));
            LocalDate today = LocalDate.of(2026, 12, 26);
            String both = Contributions.projects(month, sample(), "2026", today);
            contains(both, "data-toggle=\"network\"");
            contains(both, "data-months=\"Commits by project in 2026\"");
            // On January 1st there are no commits yet, but there are still projects.
            String january = Contributions.projects(List.of(), sample(), "2027", LocalDate.of(2027, 1, 1));
            contains(january, "class=\"network\"");
            lacks(january, "data-toggle");
            String months = Contributions.projects(month, List.of(), "2026", today);
            contains(months, "<figcaption>Commits by project in 2026</figcaption>");
            lacks(months, "network");
        });

        test("the request to GitHub has as many closing brackets as opening ones", () -> {
            equal(Contributions.QUERY.chars().filter(c -> c == '{').count(), Contributions.QUERY.chars().filter(c -> c == '}').count());
        });

        test("the saved page has the network, going to the same Discord link as DISCORD_URL", () -> {
            // If this fails after changing DISCORD_URL, run ./run.sh refresh.
            contains(Files.readString(Path.of("activity.html")), "class=\"network-hub\" href=\"" + Network.discord() + "\"");
        });

        test("network.js is only asked for by the activity page, with its fingerprint", () -> {
            isTrue(Client.get("/activity").text().matches("(?s).*data-src=\"network\\.js\\?v=[0-9a-f]{8}\".*"), "fingerprinted");
            for (String path : List.of("/", "/work", "/contact", "/terminal")) lacks(Client.get(path).text(), "network.js");
            equal(200, Client.get("/network.js").status());
            isTrue(List.of(Snapshot.FILES).contains("network.js"), "in the GitHub Pages copy");
        });
    }
}
