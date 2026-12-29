package portfolio;

import static portfolio.Check.contains;
import static portfolio.Check.equal;
import static portfolio.Check.isTrue;
import static portfolio.Check.lacks;
import static portfolio.Check.section;
import static portfolio.Check.test;

import java.io.ByteArrayInputStream;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import java.util.zip.GZIPInputStream;

/** The server: which addresses give which pages, and the headers that come with them. */
final class ServerTest {
    private ServerTest() {}

    static void run() {
        section("Server");

        test("the home page loads", () -> {
            Client.Reply home = Client.get("/");
            equal(200, home.status());
            equal("text/html; charset=utf-8", home.header("Content-Type"));
            contains(home.text(), "<span class=\"hero-hi\">Hi, I'm Abel Garcia, aka</span> <span class=\"hero-name\">coding_squrl.");
        });

        test("every page carries its styles, so nothing holds up the first paint", () -> {
            for (String path : new String[] {"/", "/work", "/activity", "/contact", "/terminal"}) {
                Client.Reply page = Client.get(path);
                lacks(page.text(), "rel=\"stylesheet\"");
                contains(page.text(), Server.FONT_PRELOAD);
                contains(page.text(), "<style>" + Client.get("/style.css").text() + "</style>");
                lacks(page.text().substring(page.text().indexOf("</style>")), "<!--");
                // The scripts wait until the page is up.
                equal(0, page.text().split("<script src=\"[^\"]*\">", -1).length - 1);
            }
        });

        test("each page's security policy allows exactly the styles and the one script inside it, and no others", () -> {
            for (String path : new String[] {"/", "/work", "/activity", "/resume", "/contact", "/terminal"}) {
                Client.Reply page = Client.get(path);
                String html = page.text();
                String policy = Server.CSP
                        .replace("style-src 'self'", "style-src 'self' " + fingerprint(html, "<style>", "</style>"))
                        .replace("script-src 'self'", "script-src 'self' " + fingerprint(html, "<script>", "</script>"));
                equal(policy, page.header("Content-Security-Policy"));
                lacks(policy, "unsafe-inline");
                equal(2, html.split("<style", -1).length);
                equal(2, html.split("<script>", -1).length);
                // The colours are chosen before there's anything to draw, or the wrong ones would flash.
                contains(html, "<script>" + new String(Server.publicFile("theme.js"), StandardCharsets.UTF_8) + "</script>");
                isTrue(html.indexOf("<script>") < html.indexOf("<style>"), "theme.js is above the styles");
                isTrue(html.indexOf("theme-color") < html.indexOf("<script>"), "theme.js can find the browser bar's colour");
                // A browser that kept its copy takes the policy from the 304, so it has to match too.
                equal(policy, Client.get(path, "If-None-Match: " + page.header("ETag")).header("Content-Security-Policy"));
            }
        });

        test("the headline and buttons are never hidden, by the styles or by a script", () -> {
            String css = Client.get("/style.css").text();
            var rules = java.util.regex.Pattern.compile("([^{}]*)\\{([^{}]*)\\}").matcher(css);
            while (rules.find()) {
                if (rules.group(1).matches("(?s).*\\.hero-(name|hi|actions|sub|status)\\b[^,: ]*(,.*)?")) {
                    isTrue(!rules.group(2).matches("(?s).*(opacity:0|visibility:hidden|display:none).*"), rules.group(1) + " stays visible");
                }
            }
            String js = Client.get("/motion.js").text();
            for (String part : new String[] {"name", "hi", "actions", "sub", "status"}) lacks(js, ".hero-" + part);
        });

        test("the agent sends questions only to the address the security policy allows", () -> {
            String page = Client.get("/").text();
            int at = page.indexOf("<meta name=\"agent-endpoint\" content=\"");
            isTrue(at >= 0, "the home page has the agent-endpoint meta tag");
            int from = at + "<meta name=\"agent-endpoint\" content=\"".length();
            String endpoint = page.substring(from, page.indexOf('"', from));
            if (endpoint.isEmpty()) {
                equal("", Server.AGENT_ORIGIN);
            } else {
                isTrue(endpoint.startsWith(Server.AGENT_ORIGIN + "/") || endpoint.equals(Server.AGENT_ORIGIN),
                        "the endpoint " + endpoint + " is on " + Server.AGENT_ORIGIN);
                isTrue(Server.AGENT_ORIGIN.startsWith("https://"), "the agent is on https");
                contains(Server.CSP, "connect-src 'self' " + Server.GA_HOSTS + " " + Server.AGENT_ORIGIN + ";");
            }
        });

        // The links pane, beside the terminal (on phones, a sheet from the statusline).
        test("the Discord link opens the app on computers, with a web link for phones and as a fallback", () -> {
            String links = links();
            contains(links, "href=\"discord://-/users/557407919063433217\"");
            contains(links, "<li class=\"discord-web\">\n          <a href=\"https://discord.com/users/557407919063433217\">");
            contains(links, "<a class=\"ln-alt\" href=\"https://discord.com/users/557407919063433217\">web<span class=\"visually-hidden\"> version of Discord</span></a>");
        });

        test("the links pane links to my LinkedIn, and Google is told it's mine", () -> {
            contains(links(), "<a href=\"https://www.linkedin.com/in/coding-squrl-undefined-27789244a/\">");
            contains(Client.get("/").text(), "\"https://www.linkedin.com/in/coding-squrl-undefined-27789244a/\",");
        });

        test("every link in the links pane has a logo and a visible name", () -> {
            String links = links();
            for (String name : new String[] {"github", "linkedin", "discord", "buy me a coffee"}) {
                contains(links, "<span class=\"ln-name\">" + name + "</span>");
            }
            isTrue(links.split("<svg ", -1).length - 1 == 5, "five logos (two for Discord)");
            lacks(links, "<script");
        });

        test("the links pane links to my GitHub, and the statusline can open it on phones", () -> {
            contains(links(), "<a href=\"https://github.com/codingsqurl\">");
            contains(Client.get("/").text(), "data-sheet=\"links\" aria-controls=\"links\"");
        });

        test("the server sets request and response timeouts, so a slow bot can't tie it up", () -> {
            // The test server is already running, so start() has called harden().
            equal("20", System.getProperty("sun.net.httpserver.maxReqTime"));
            equal("30", System.getProperty("sun.net.httpserver.maxRspTime"));
            equal("50", System.getProperty("sun.net.httpserver.maxReqHeaders"));
            equal("16384", System.getProperty("sun.net.httpserver.maxReqHeaderSize"));
        });

        test("other sites can't embed this site's files", () -> {
            equal("same-origin", Client.get("/").header("Cross-Origin-Resource-Policy"));
        });

        test("every page carries the security headers", () -> {
            for (String path : new String[] {"/", "/work", "/activity", "/contact", "/style.css", "/favicon.svg", "/nope"}) {
                Client.Reply reply = Client.get(path);
                for (Map.Entry<String, String> header : Server.SECURITY_HEADERS.entrySet()) {
                    if (header.getKey().equals("Content-Security-Policy") && !path.contains(".")) {
                        continue; // checked separately: each page names its own styles, and so does the 404 page
                    }
                    equal(header.getValue(), reply.header(header.getKey()));
                }
            }
        });

        test("responses don't say what server software runs the site", () -> {
            equal(null, Client.get("/").header("Server"));
        });

        test("the home page is checked for changes on every visit", () -> {
            equal("no-cache", Client.get("/").header("Cache-Control"));
        });

        test("a repeat visit with an unchanged page gets 304 and no body", () -> {
            String etag = Client.get("/").header("ETag");
            Client.Reply again = Client.get("/", "If-None-Match: " + etag);
            equal(304, again.status());
            equal(0, again.body().length);
        });

        test("a different ETag gets the full page", () -> {
            equal(200, Client.get("/", "If-None-Match: \"stale\"").status());
        });

        test("HEAD gets the headers and length but no body", () -> {
            Client.Reply head = Client.send("HEAD", "/", Client.freshIp());
            equal(200, head.status());
            isTrue(Integer.parseInt(head.header("Content-Length")) > 1000, "a real length");
            equal(0, head.body().length);
        });

        test("text is squashed with gzip when the browser accepts it", () -> {
            Client.Reply plain = Client.get("/");
            Client.Reply zipped = Client.get("/", "Accept-Encoding: gzip, br");
            equal("gzip", zipped.header("Content-Encoding"));
            isTrue(zipped.body().length < plain.body().length / 2, "much smaller");
            byte[] unzipped = new GZIPInputStream(new ByteArrayInputStream(zipped.body())).readAllBytes();
            equal(plain.text(), new String(unzipped, StandardCharsets.UTF_8));
        });

        test("images aren't gzipped, since they're already compressed", () -> {
            equal(null, Client.get("/og-image.png", "Accept-Encoding: gzip").header("Content-Encoding"));
        });

        test("the stylesheet is still there for the last visitors whose page links to it", () -> {
            equal("public, max-age=600", Client.get("/style.css").header("Cache-Control"));
            equal("public, max-age=600", Client.get("/style.css?v=old").header("Cache-Control"));
            equal("text/css; charset=utf-8", Client.get("/style.css").header("Content-Type"));
        });

        test("the public files load with the right types", () -> {
            equal("image/svg+xml", Client.get("/favicon.svg").header("Content-Type"));
            equal("image/png", Client.get("/og-image.png").header("Content-Type"));
            equal("image/x-icon", Client.get("/favicon.ico").header("Content-Type"));
            equal("application/manifest+json", Client.get("/site.webmanifest").header("Content-Type"));
            equal("application/pdf", Client.get("/resume.pdf").header("Content-Type"));
            for (String icon : List.of("/apple-touch-icon.png", "/icon-192.png", "/icon-512.png")) equal(200, Client.get(icon).status());
            equal("text/javascript; charset=utf-8", Client.get("/consent.js").header("Content-Type"));
            equal("text/javascript; charset=utf-8", Client.get("/motion.js").header("Content-Type"));
            equal(200, Client.get("/gsap.min.js").status());
            equal("text/plain; charset=utf-8", Client.get("/robots.txt").header("Content-Type"));
            equal("public, max-age=86400", Client.get("/robots.txt").header("Cache-Control"));
        });

        test("the sitemap is served as XML and lists every page", () -> {
            Client.Reply sitemap = Client.get("/sitemap.xml");
            equal(200, sitemap.status());
            equal("application/xml; charset=utf-8", sitemap.header("Content-Type"));
            for (String path : Server.PAGES.keySet()) {
                contains(sitemap.text(), "<loc>https://codingsqurl.com" + path + "</loc>");
            }
            contains(sitemap.text(), "<loc>https://codingsqurl.com/terminal</loc>");
        });

        test("the terminal page loads, with only this site's scripts", () -> {
            Client.Reply terminal = Client.get("/terminal");
            equal(200, terminal.status());
            equal("text/html; charset=utf-8", terminal.header("Content-Type"));
            equal("no-cache", terminal.header("Cache-Control"));
            contains(terminal.text(), "I basically live in the terminal.");
            contains(terminal.text(), "there's no place like 127.0.0.1");
            equal(200, Client.get("/motion.js?v=whatever").status());
            // The only scripts are the cookie banner, the animations, the ASCII intro and the agent's answers, all from this site.
            isTrue(terminal.text().matches("(?s).*<script src=\"consent\\.js\\?v=[0-9a-f]{8}\" defer></script>.*"), "consent.js script");
            isTrue(terminal.text().matches("(?s).*<script src=\"gsap\\.min\\.js\\?v=[0-9a-f]{8}\" defer></script>.*"), "gsap script");
            isTrue(terminal.text().matches("(?s).*<script src=\"motion\\.js\\?v=[0-9a-f]{8}\" defer></script>.*"), "motion.js script");
            isTrue(terminal.text().matches("(?s).*<script src=\"ascii\\.js\\?v=[0-9a-f]{8}\" defer></script>.*"), "ascii.js script");
            isTrue(terminal.text().matches("(?s).*<script src=\"brain\\.js\\?v=[0-9a-f]{8}\" defer></script>.*"), "brain.js script");
            // And theme.js, which is inside the page.
            equal(6, terminal.text().split("<script", -1).length - 1);
            lacks(terminal.text(), "<script src=\"http");
        });

        test("on phones, the statusline links to the terminal page and back to the tabs", () -> {
            String home = Client.get("/").text();
            contains(home, "<a class=\"ll-link ll-terminal\" href=\"terminal\">:terminal</a>");
            contains(home, "<a class=\"ll-link\" href=\"#tabs\">pages</a>");
            contains(home, "id=\"tabs\"");
        });

        test("the home page's nav links to the terminal page", () -> {
            contains(Client.get("/").text(), "<a class=\"tabline-out\" href=\"terminal\">:terminal</a>");
        });

        test("robots.txt allows everything and points to the sitemap", () -> {
            String robots = Client.get("/robots.txt").text();
            contains(robots, "Allow: /");
            contains(robots, "Sitemap: https://codingsqurl.com/sitemap.xml");
        });

        test("the page tells search engines its title, summary and official address", () -> {
            String page = Client.get("/").text();
            contains(page, "<title>coding squrl · Self-Taught Full-Stack Developer</title>");
            contains(page, "<meta name=\"description\" content=\"Abel Garcia (coding_squrl), a self-taught full-stack developer");
            contains(page, "<meta name=\"author\" content=\"Abel Garcia\">");
            contains(page, "<link rel=\"canonical\" href=\"https://codingsqurl.com/\">");
        });

        test("the structured data for Google is valid JSON and names me", () -> {
            String page = Client.get("/").text();
            int start = page.indexOf("<script type=\"application/ld+json\">");
            isTrue(start >= 0, "structured data present");
            String json = page.substring(page.indexOf('>', start) + 1, page.indexOf("</script>", start));
            java.util.Map<?, ?> data = (java.util.Map<?, ?>) Json.parse(json);
            java.util.Map<?, ?> person = (java.util.Map<?, ?>) ((java.util.List<?>) data.get("@graph")).get(0);
            equal("Person", person.get("@type"));
            equal("Abel Garcia", person.get("name"));
            contains(person.get("alternateName").toString(), "coding_squrl");
            contains(person.get("sameAs").toString(), "https://github.com/codingsqurl");
        });

        test("nothing else in the repo can be reached, even by name", () -> {
            for (String path : new String[] {"/README.md", "/404.html", "/500.html", "/Dockerfile",
                    "/fly.toml", "/run.sh", "/CHECKLIST.md", "/server/src/portfolio/Server.java", "/a/b/c"}) {
                equal(404, Client.get(path).status());
            }
        });

        test("missing pages get the 404 page, with inline styles allowed for it alone", () -> {
            Client.Reply missing = Client.get("/nope");
            equal(404, missing.status());
            contains(missing.text(), "<title>Page not found");
            equal(Server.CSP_OWN_STYLES.replace("script-src 'self'", "script-src 'self' " + fingerprint(missing.text(), "<script>", "</script>")),
                    missing.header("Content-Security-Policy"));
            contains(Server.CSP_OWN_STYLES, "style-src 'self' 'unsafe-inline'");
        });

        test("/work/ and /work.html go to /work, and the same for every page", () -> {
            for (String page : new String[] {"/work", "/activity", "/resume", "/contact", "/terminal"}) {
                for (String other : new String[] {page + "/", page + ".html"}) {
                    Client.Reply reply = Client.get(other);
                    equal(301, reply.status());
                    equal(page, reply.header("Location"));
                }
            }
            equal("/", Client.get("/index.html").header("Location"));
            equal("/work?utm_source=x", Client.get("/work/?utm_source=x").header("Location"));
            // Only real pages: never an address someone else made up.
            for (String bad : new String[] {"/nope/", "/work//", "/404.html"}) equal(404, Client.get(bad).status());
            equal(null, Client.get("//evil.example/").header("Location"));
        });

        test("if something breaks, visitors get a proper page and no details", () -> {
            Server.Router real = Server.router;
            Server.router = exchange -> {
                exchange.getResponseHeaders().set("Cache-Control", "public, max-age=600");
                throw new IllegalStateException("secret detail");
            };
            try {
                Client.Reply broken = Client.get("/");
                equal(500, broken.status());
                equal("text/html; charset=utf-8", broken.header("Content-Type"));
                equal("no-store", broken.header("Cache-Control"));
                equal("nosniff", broken.header("X-Content-Type-Options"));
                contains(broken.text(), "<title>Something broke");
                lacks(broken.text(), "secret detail");
                // It can't count on any other file loading. theme.js is inside it.
                lacks(broken.text(), "<script src");
                contains(broken.header("Content-Security-Policy"), fingerprint(broken.text(), "<script>", "</script>"));
            } finally {
                Server.router = real;
            }
            equal(200, Client.get("/").status());
        });

        test("the log says when, who, what, how long and with what, and can't be faked", () -> {
            var when = java.time.Instant.parse("2027-01-02T03:04:05.678Z");
            equal("2027-01-02T03:04:05.678Z 203.0.113.9 \"GET /work\" 200 12ms \"Firefox\"",
                    Server.logLine(when, "203.0.113.9", "GET", "/work", 200, 12, "Firefox"));
            contains(Server.logLine(when, "x", "GET", "/", 200, 1, null), "\"-\"");
            lacks(Server.logLine(when, "x", "GET", "/", 200, 1, "a\nfake \"line\""), "\n");
            isTrue(Server.printable("a".repeat(5000)).length() < 400, "long ones are cut");
        });

        test("gzip is only used for browsers that want it", () -> {
            for (String yes : new String[] {"gzip", "br, gzip", "gzip;q=0.5", "*", "GZIP", "gzip; q=1.0"}) isTrue(Server.acceptsGzip(yes), yes);
            for (String no : new String[] {"", "br", "gzip;q=0", "gzip; q=0.0", "gzip;q=0, *", "*;q=0", "identity"}) isTrue(!Server.acceptsGzip(no), no);
            isTrue(!Server.acceptsGzip(null), "no header");
            equal(null, Client.get("/", "Accept-Encoding: gzip;q=0").header("Content-Encoding"));
        });

        test("a file asked for by its fingerprint is kept for a year, and only then", () -> {
            // The activity page has every script; motion.js loads network.js from its data-src.
            var scripts = java.util.regex.Pattern.compile("<(?:script |div class=\"network\" data-)src=\"([^\"]+)\"")
                    .matcher(Client.get("/activity").text());
            int seen = 0;
            while (scripts.find()) {
                seen++;
                equal("public, max-age=31536000, immutable", Client.get("/" + scripts.group(1)).header("Cache-Control"));
            }
            equal(Server.SCRIPTS.length, seen);
            equal("public, max-age=3600", Client.get("/motion.js").header("Cache-Control"));
            equal("public, max-age=3600", Client.get("/motion.js?v=00000000").header("Cache-Control"));
        });

        test("files that haven't changed aren't sent again", () -> {
            for (String file : new String[] {"/motion.js", "/og-image.png", "/plex-mono.woff2", "/style.css"}) {
                String etag = Client.get(file).header("ETag");
                for (String has : new String[] {etag, "W/" + etag, "\"old\", " + etag, "*"}) {
                    Client.Reply again = Client.get(file, "If-None-Match: " + has);
                    equal(304, again.status());
                    equal(0, again.body().length);
                }
                equal(200, Client.get(file, "If-None-Match: \"old\"").status());
            }
        });

        test("the health check answers ok, whatever site name Fly asks for", () -> {
            Client.Reply health = Client.send("GET", "/healthz", null, "Host: 10.0.0.5:8080");
            equal(200, health.status());
            equal("ok", health.text());
            equal("no-store", health.header("Cache-Control"));
        });

        test("the health check still only allows reading", () -> {
            Client.Reply post = Client.send("POST", "/healthz", null, "Content-Length: 0");
            equal(405, post.status());
            equal("GET, HEAD", post.header("Allow"));
        });
    }

    /** Just the links pane from the home page, from its opening tag to its closing one. */
    private static String links() throws Exception {
        String page = Client.get("/").text();
        int start = page.indexOf("<nav class=\"links-pane\"");
        isTrue(start >= 0, "the home page has the links pane");
        return page.substring(start, page.indexOf("</nav>", start));
    }

    /** How a security policy names the text between two tags: by its fingerprint. */
    private static String fingerprint(String html, String open, String close) throws Exception {
        int from = html.indexOf(open) + open.length();
        String text = html.substring(from, html.indexOf(close, from));
        return "'sha256-" + java.util.Base64.getEncoder().encodeToString(
                java.security.MessageDigest.getInstance("SHA-256").digest(text.getBytes(StandardCharsets.UTF_8))) + "'";
    }
}
