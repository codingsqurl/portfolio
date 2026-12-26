package portfolio;

import java.util.ArrayList;
import java.util.Collection;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * The network of my projects at the top of the activity page: me in the middle, linked to my Discord,
 * my projects around me, and the languages, tools and topics each one uses.
 *
 * What's written into the page is a plain list of links, so it works without a script and
 * from the keyboard. network.js reads that same list and draws it in 3D. It goes between
 * these two comments in activity.html:
 *
 *     <!-- GITHUB-NETWORK -->
 *     <!-- /GITHUB-NETWORK -->
 */
final class Network {
    private Network() {}

    // ---------- Where the middle of the network goes ----------
    // TODO: put the Discord invite link here, like "https://discord.gg/...", then run
    // ./run.sh refresh. Until it starts with https://, the middle goes to my Discord profile,
    // which is the link the rest of the site already uses.
    static final String DISCORD_URL = "PUT-THE-DISCORD-INVITE-LINK-HERE";
    static final String DISCORD_PROFILE = "https://discord.com/users/557407919063433217";

    static final String START = "<!-- GITHUB-NETWORK -->";
    static final String END = "<!-- /GITHUB-NETWORK -->";
    static final Pattern PATTERN = Pattern.compile(Pattern.quote(START) + ".*?" + Pattern.quote(END), Pattern.DOTALL);

    /** Returns the page with the network swapped for a fresh one. Without any projects (GitHub
     *  only lists them with a token) the saved one stays, since it's the top of the page. */
    static String insert(String page, List<Node> projects) {
        if (projects.isEmpty()) return page;
        return PATTERN.matcher(page).replaceAll(Matcher.quoteReplacement(START + "\n" + html(projects) + "        " + END));
    }

    static String discord() {
        return DISCORD_URL.startsWith("https://") ? DISCORD_URL : DISCORD_PROFILE;
    }

    /** The part of the request to GitHub (Contributions.QUERY) that asks for each project. The
     *  package.json and fly.toml say which tools it uses; most projects don't have both. */
    static final String QUERY = " repositories(first: 100, ownerAffiliations: OWNER, privacy: PUBLIC,"
            + " isFork: false, orderBy: {field: PUSHED_AT, direction: DESC}) { nodes {"
            + " name url isPrivate isFork isArchived"
            + " languages(first: 10, orderBy: {field: SIZE, direction: DESC}) { nodes { name } }"
            + " repositoryTopics(first: 20) { nodes { topic { name } } }"
            + " defaultBranchRef { target { ... on Commit { history { totalCount } } } }"
            + " packages: object(expression: \"HEAD:package.json\") { ... on Blob { text } }"
            + " fly: object(expression: \"HEAD:fly.toml\") { ... on Blob { byteSize } } } }";

    /** One project and what it's made with. commits is every one on its main branch, so it can
     *  differ from the months, which also count work on other branches. */
    record Node(String name, String url, int commits, Set<String> languages, Set<String> tools, Set<String> topics) {}

    // GitHub counts these as languages, but they say more about a project as tools.
    private static final Map<String, String> LANGUAGE_TOOLS = Map.of("Dockerfile", "Docker", "PLpgSQL", "PostgreSQL");

    // The packages worth showing, and what to call them.
    private static final Map<String, String> PACKAGES = Map.ofEntries(
            Map.entry("next", "Next.js"), Map.entry("react", "React"), Map.entry("vue", "Vue"),
            Map.entry("svelte", "Svelte"), Map.entry("astro", "Astro"), Map.entry("express", "Express"),
            Map.entry("tailwindcss", "Tailwind"), Map.entry("vite", "Vite"), Map.entry("three", "Three.js"),
            Map.entry("gsap", "GSAP"), Map.entry("better-sqlite3", "SQLite"), Map.entry("pg", "PostgreSQL"),
            Map.entry("stripe", "Stripe"));

    // Topics that are really a tool, so "nextjs" and the next package are one node, not two.
    private static final Map<String, String> TOPIC_TOOLS = Map.ofEntries(
            Map.entry("nextjs", "Next.js"), Map.entry("react", "React"), Map.entry("sqlite", "SQLite"),
            Map.entry("postgresql", "PostgreSQL"), Map.entry("tailwindcss", "Tailwind"), Map.entry("tailwind", "Tailwind"),
            Map.entry("docker", "Docker"), Map.entry("vite", "Vite"), Map.entry("stripe", "Stripe"),
            Map.entry("fly-io", "Fly.io"), Map.entry("flyio", "Fly.io"), Map.entry("gsap", "GSAP"));

    /** Reads the projects out of GitHub's reply, newest first. The same ones get left out as
     *  on the work page: private, forked, archived, or in Projects.SKIP. */
    static List<Node> parse(Map<String, Object> user) {
        List<Node> projects = new ArrayList<>();
        for (Map<String, Object> repo : nodes(user.get("repositories"))) {
            // Private has to be a plain "false": if GitHub doesn't say, the name stays off the page.
            if (!Boolean.FALSE.equals(repo.get("isPrivate")) || Boolean.TRUE.equals(repo.get("isFork"))
                    || Boolean.TRUE.equals(repo.get("isArchived")) || !(repo.get("name") instanceof String name)
                    || Projects.SKIP.contains(name) || projects.size() == Projects.MAX_CARDS) {
                continue;
            }
            Set<String> languages = new LinkedHashSet<>();
            Set<String> tools = new LinkedHashSet<>();
            Set<String> topics = new LinkedHashSet<>();
            for (Map<String, Object> language : nodes(repo.get("languages"))) {
                String called = String.valueOf(language.get("name"));
                if (LANGUAGE_TOOLS.containsKey(called)) tools.add(LANGUAGE_TOOLS.get(called));
                else languages.add(called);
            }
            tools.addAll(packages(map(repo.get("packages")).get("text")));
            if (repo.get("fly") != null) tools.add("Fly.io");
            for (Map<String, Object> item : nodes(repo.get("repositoryTopics"))) {
                String topic = String.valueOf(map(item.get("topic")).get("name"));
                if (TOPIC_TOOLS.containsKey(topic)) tools.add(TOPIC_TOOLS.get(topic));
                else if (languages.stream().noneMatch(topic::equalsIgnoreCase)) topics.add(topic);
            }
            Object commits = map(map(map(repo.get("defaultBranchRef")).get("target")).get("history")).get("totalCount");
            projects.add(new Node(name, "https://github.com/" + Projects.USER + "/" + name,
                    commits instanceof Double count ? count.intValue() : 0, languages, tools, topics));
        }
        return projects;
    }

    /** The tools named in a package.json, if there is one and it can be read. */
    private static Set<String> packages(Object text) {
        Set<String> tools = new LinkedHashSet<>();
        if (!(text instanceof String json)) return tools;
        try {
            Map<String, Object> file = map(Json.parse(json));
            for (String list : List.of("dependencies", "devDependencies")) {
                for (String used : map(file.get(list)).keySet()) {
                    if (PACKAGES.containsKey(used)) tools.add(PACKAGES.get(used));
                }
            }
        } catch (RuntimeException broken) {
            // One project's broken file shouldn't cost the page its graph.
        }
        return tools;
    }

    /** The list network.js draws: me first, then a link for each project. Empty without data. */
    static String html(List<Node> projects) {
        if (projects.isEmpty()) return "";
        StringBuilder items = new StringBuilder();
        for (Node project : projects) {
            List<String> uses = new ArrayList<>(project.languages());
            uses.addAll(project.tools());
            uses.addAll(project.topics());
            String commits = String.format(Locale.US, "%,d", project.commits()) + (project.commits() == 1 ? " commit" : " commits") + " on main";
            items.append("            <li><a href=\"").append(Html.escape(project.url()))
                    .append("\" target=\"_blank\" rel=\"noopener\" data-commits=\"").append(project.commits())
                    .append("\" data-languages=\"").append(joined(project.languages()))
                    .append("\" data-tools=\"").append(joined(project.tools()))
                    .append("\" data-topics=\"").append(joined(project.topics()))
                    .append("\">").append(Html.escape(project.name())).append("<span class=\"visually-hidden\">")
                    .append(project.commits() == 0 ? "" : ", " + commits)
                    .append(uses.isEmpty() ? "" : ", " + Html.escape(String.join(", ", uses)))
                    .append(" (opens in a new tab)</span></a></li>\n");
        }
        // data-src, not src: motion.js loads the script once the page is up. The server
        // adds the file's fingerprint to it, like it does for the other scripts.
        return "        <div class=\"network\" data-src=\"network.js\">\n"
                + "          <ul class=\"network-list\">\n"
                + "            <li><a class=\"network-hub\" href=\"" + Html.escape(discord())
                + "\" target=\"_blank\" rel=\"noopener\">" + Projects.USER + " on Discord"
                + "<span class=\"visually-hidden\"> (opens in a new tab)</span></a></li>\n"
                + items
                + "          </ul>\n"
                + "        </div>\n";
    }

    private static String joined(Collection<String> names) {
        return Html.escape(String.join("|", names));
    }

    // GitHub leaves out or nulls anything a project doesn't have, so these never fail.
    @SuppressWarnings("unchecked")
    private static Map<String, Object> map(Object value) {
        return value instanceof Map<?, ?> found ? (Map<String, Object>) found : Map.of();
    }

    private static List<Map<String, Object>> nodes(Object list) {
        return map(list).get("nodes") instanceof List<?> found
                ? found.stream().filter(Map.class::isInstance).map(Network::map).toList() : List.of();
    }
}
