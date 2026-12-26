package portfolio;

import static portfolio.Check.contains;
import static portfolio.Check.equal;
import static portfolio.Check.isTrue;
import static portfolio.Check.lacks;
import static portfolio.Check.section;
import static portfolio.Check.test;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.LinkedHashMap;
import java.util.Map;

/** The GitHub Pages copy: the security policy, link previews, 404 links and CNAME. */
final class SnapshotTest {
    private SnapshotTest() {}

    static final String BASE = "https://codingsqurl.com/";

    static void run() {
        section("Snapshot");

        test("the home page carries the security policy in a meta tag", () -> {
            String page = Snapshot.forPages(Server.finish(Files.readString(Path.of("index.html"))), BASE);
            contains(page, "<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'self';");
            // Only this site's own scripts and Google Analytics may run. The one inside the page
            // (theme.js) is allowed by its fingerprint, so nothing else written into it can.
            isTrue(page.matches("(?s).*script-src 'self' 'sha256-[^']+' https://www\\.googletagmanager\\.com;.*"), "the scripts allowed");
            lacks(page, "unsafe-inline");
            // It allows the styles inside the page, and comes before them, or browsers would block them.
            contains(page, "style-src 'self' 'sha256-");
            isTrue(page.indexOf("Content-Security-Policy") < page.indexOf("<style>"), "the policy is before the styles");
            isTrue(page.indexOf("Content-Security-Policy") < page.indexOf("<script>"), "and before the script");
        });

        test("the Pages copy includes the cookie banner script", () -> {
            boolean found = false;
            for (String name : Snapshot.FILES) found |= name.equals("consent.js");
            isTrue(found, "consent.js is in Snapshot.FILES");
        });

        test("the meta tag leaves out frame-ancestors, which browsers ignore there", () -> {
            lacks(Snapshot.cspMeta(Server.CSP), "frame-ancestors");
        });

        test("the headers for Cloudflare in docs/cloudflare.md match the server's", () -> {
            Map<String, String> expected = new LinkedHashMap<>(Server.SECURITY_HEADERS);
            // The header allows inline styles and scripts because each page's meta tag, which browsers
            // enforce as well, names the exact ones. docs/cloudflare.md explains why.
            expected.put("Content-Security-Policy",
                    Server.CSP_OWN_STYLES.replace("script-src 'self'", "script-src 'self' 'unsafe-inline'"));
            expected.put("X-Frame-Options", "DENY");

            String doc = Files.readString(Path.of("docs/cloudflare.md"));
            String start = "```headers\n";
            contains(doc, start);
            String list = doc.substring(doc.indexOf(start) + start.length());
            Map<String, String> written = new LinkedHashMap<>();
            for (String line : list.substring(0, list.indexOf("\n```")).split("\n")) {
                String[] parts = line.split(": ", 2);
                written.put(parts[0], parts[1]);
            }
            equal(expected, written);
        });

        test("link previews point at the Pages address", () -> {
            String page = Snapshot.forPages(Server.finish(Files.readString(Path.of("index.html"))), BASE);
            contains(page, "property=\"og:url\" content=\"" + BASE + "\"");
            contains(page, "property=\"og:image\" content=\"" + BASE + "og-image.png\"");
            // And they follow the copy if it's ever published somewhere else.
            contains(Snapshot.forPages(Server.finish(Files.readString(Path.of("index.html"))), "https://x.example/"),
                    "property=\"og:url\" content=\"https://x.example/\"");
        });

        test("the canonical address and structured data point at the Pages address too", () -> {
            String page = Snapshot.forPages(Server.finish(Files.readString(Path.of("index.html"))), BASE);
            contains(page, "<link rel=\"canonical\" href=\"" + BASE + "\">");
            contains(page, "\"url\": \"" + BASE + "\"");
        });

        test("the sitemap points at the Pages address and is dated the day it's built", () -> {
            String sitemap = Snapshot.sitemapForPages(Files.readString(Path.of("sitemap.xml")), BASE,
                    java.time.LocalDate.of(2027, 3, 4));
            contains(sitemap, "<loc>" + BASE + "</loc>");
            contains(sitemap, "<lastmod>2027-03-04</lastmod>");
        });

        test("the 404 page's links stay at the root of the custom domain", () -> {
            String page = Snapshot.notFoundForPages(Server.ownStyles("404.html"), BASE);
            // theme.js is inside it, exactly as the policy names it.
            contains(page, "<script>" + new String(Server.publicFile("theme.js"), java.nio.charset.StandardCharsets.UTF_8) + "</script>");
            contains(page, "script-src 'self' 'sha256-");
            contains(page, "href=\"/favicon.svg\"");
            contains(page, "src=\"/ascii.js\"");
            contains(page, "href=\"/\"");
            lacks(page, "\"/portfolio/");
            contains(page, "style-src 'self' 'unsafe-inline'");
        });

        test("the CNAME file is the custom domain on one line", () -> {
            isTrue(Snapshot.cname(BASE).equals("codingsqurl.com\n"), "CNAME is codingsqurl.com");
        });

        test("nothing in the Pages copy points at the old github.io address", () -> {
            String page = Snapshot.forPages(Server.finish(Files.readString(Path.of("index.html"))), BASE);
            String terminal = Snapshot.forPages(Server.finish(Files.readString(Path.of("terminal.html"))), BASE);
            lacks(page, "codingsqurl.github.io/portfolio");
            lacks(terminal, "codingsqurl.github.io/portfolio");
            lacks(page, "\"/portfolio/");
            lacks(terminal, "\"/portfolio/");
        });
    }
}
