package portfolio;

import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDate;

/**
 * Builds a static copy of the site for GitHub Pages, with fresh data from GitHub.
 *
 * GitHub Pages can only host files, not run this server, so this does once what
 * the server does on every refresh: fills in the project cards and contribution
 * graph. Then it adjusts the pages for their new home:
 *
 * - Pages can't send headers of our own, so the security policy goes in a meta tag instead,
 *   with the fingerprint of the styles inside that page. (frame-ancestors only works as a
 *   header, so it's left out.) The other headers can only come from Cloudflare, once it's
 *   switched on in front: see docs/cloudflare.md. The meta tag has to stay even then.
 * - Every full address (link previews, the canonical address, the structured data,
 *   the sitemap and robots.txt) points at wherever this copy is going.
 * - A CNAME file names the custom domain (codingsqurl.com) for GitHub Pages.
 * - If the Pages address has a folder (like /portfolio/), the 404 page's links get it.
 *
 * Unlike the server, it stops with an error if GitHub can't be reached, so it
 * never publishes stale data by accident. Run it with:
 *
 *     ./run.sh pages
 */
public final class Snapshot {
    private Snapshot() {}

    static final String[] FILES = {"style.css", "consent.js", "motion.js", "ascii.js", "brain.js", "network.js", "gsap.min.js", "ScrollTrigger.min.js", "favicon.svg", "favicon.ico", "apple-touch-icon.png", "icon-192.png", "icon-512.png", "site.webmanifest", "og-image.png", "case-woodchuckers.webp", "case-eande.webp", "case-portfolio.webp", "resume.pdf", "squirrel.png", "space-grotesk.woff2", "plex-mono.woff2"};
    static final String HOME = "https://codingsqurl.com/"; // the address written in the files

    public static void main(String[] args) throws Exception {
        if (args.length != 2) {
            System.err.println("usage: Snapshot <output folder> <site address, e.g. https://codingsqurl.com/>");
            System.exit(2);
        }
        Path out = Path.of(args[0]);
        String base = args[1].endsWith("/") ? args[1] : args[1] + "/";
        Files.createDirectories(out);

        var repos = Projects.fetchRepos();
        var calendar = Contributions.fetchCalendar();

        // On GitHub Pages, /work serves work.html, and so on, so the same links work there.
        for (String file : Server.PAGES.values()) {
            String page = Files.readString(Server.SITE.resolve(file), StandardCharsets.UTF_8);
            page = Contributions.insertGraph(Server.withCards(file, page, repos), calendar);
            Files.writeString(out.resolve(file), forPages(Server.finish(page), base), StandardCharsets.UTF_8);
        }

        // The terminal page has no GitHub data in it.
        String terminal = Files.readString(Server.SITE.resolve("terminal.html"), StandardCharsets.UTF_8);
        Files.writeString(out.resolve("terminal.html"), forPages(Server.finish(terminal), base),
                StandardCharsets.UTF_8);

        String notFound = Files.readString(Server.SITE.resolve("404.html"), StandardCharsets.UTF_8);
        Files.writeString(out.resolve("404.html"), notFoundForPages(Minify.html(notFound), base), StandardCharsets.UTF_8);

        String robots = Files.readString(Server.SITE.resolve("robots.txt"), StandardCharsets.UTF_8);
        Files.writeString(out.resolve("robots.txt"), robots.replace(HOME, base), StandardCharsets.UTF_8);
        String sitemap = Files.readString(Server.SITE.resolve("sitemap.xml"), StandardCharsets.UTF_8);
        Files.writeString(out.resolve("sitemap.xml"), sitemapForPages(sitemap, base, LocalDate.now()), StandardCharsets.UTF_8);

        for (String name : FILES) {
            Files.write(out.resolve(name), Server.publicFile(name));
        }
        // Tells GitHub Pages to serve the files as they are, without running Jekyll on them.
        Files.writeString(out.resolve(".nojekyll"), "");
        // Tells GitHub Pages which custom domain serves this copy. It has to sit at the root.
        Files.writeString(out.resolve("CNAME"), cname(base), StandardCharsets.UTF_8);

        System.out.println("built " + out + ": " + repos.size() + " project cards, "
                + calendar.count() + " contributions in " + calendar.period());
    }

    /** The security policy as a meta tag. frame-ancestors is dropped: browsers ignore it there. */
    static String cspMeta(String policy) {
        String withoutFrames = policy.replace("; frame-ancestors 'none'", "");
        return "<meta http-equiv=\"Content-Security-Policy\" content=\"" + withoutFrames + "\">";
    }

    /** A page, adjusted for GitHub Pages. */
    static String forPages(Server.Ready page, String base) {
        return page.html()
                .replace("<meta charset=\"UTF-8\">", "<meta charset=\"UTF-8\">\n    " + cspMeta(page.csp()))
                .replace(HOME, base);
    }

    /** The sitemap, pointing at the Pages address and dated today, since that's when this copy was made. */
    static String sitemapForPages(String sitemap, String base, LocalDate today) {
        return sitemap.replace(HOME, base).replaceAll("<lastmod>[^<]*</lastmod>", "<lastmod>" + today + "</lastmod>");
    }

    /** The CNAME file: just the site's domain, like codingsqurl.com, on one line. */
    static String cname(String base) {
        return URI.create(base).getHost() + "\n";
    }

    /** The 404 page, adjusted for GitHub Pages: its links get the site's folder, if it has one. */
    static String notFoundForPages(String page, String base) {
        String folder = URI.create(base).getPath();
        return page
                .replace("<meta charset=\"UTF-8\">", "<meta charset=\"UTF-8\">\n    " + cspMeta(Server.CSP_OWN_STYLES))
                .replace("href=\"/favicon.svg\"", "href=\"" + folder + "favicon.svg\"")
                .replace("src=\"/ascii.js\"", "src=\"" + folder + "ascii.js\"")
                .replace("href=\"/\"", "href=\"" + folder + "\"");
    }
}
