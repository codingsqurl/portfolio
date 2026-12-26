package portfolio;

import static portfolio.Check.contains;
import static portfolio.Check.equal;
import static portfolio.Check.isTrue;
import static portfolio.Check.lacks;
import static portfolio.Check.section;
import static portfolio.Check.test;

import java.io.ByteArrayInputStream;
import java.nio.charset.StandardCharsets;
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
            contains(home.text(), "<span class=\"hero-hi\">Hi, I'm</span> <span class=\"hero-name\">coding_squrl.");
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

        test("each page's security policy allows exactly the styles inside it, and no others", () -> {
            for (String path : new String[] {"/", "/work", "/activity", "/contact", "/terminal"}) {
                Client.Reply page = Client.get(path);
                String html = page.text();
                String css = html.substring(html.indexOf("<style>") + 7, html.indexOf("</style>"));
                String hash = java.util.Base64.getEncoder().encodeToString(
                        java.security.MessageDigest.getInstance("SHA-256").digest(css.getBytes(StandardCharsets.UTF_8)));
                String policy = Server.CSP.replace("style-src 'self'", "style-src 'self' 'sha256-" + hash + "'");
                equal(policy, page.header("Content-Security-Policy"));
                lacks(policy, "unsafe-inline");
                equal(2, html.split("<style", -1).length);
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
            contains(links, "<a class=\"ln-alt\" href=\"https://discord.com/users/557407919063433217\" aria-label=\"Discord in the browser\">web</a>");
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
            equal("text/javascript; charset=utf-8", Client.get("/consent.js").header("Content-Type"));
            equal("text/javascript; charset=utf-8", Client.get("/motion.js").header("Content-Type"));
            equal(200, Client.get("/gsap.min.js").status());
            equal(200, Client.get("/ScrollTrigger.min.js").status());
            equal("text/plain; charset=utf-8", Client.get("/robots.txt").header("Content-Type"));
            equal("public, max-age=86400", Client.get("/robots.txt").header("Cache-Control"));
        });

        test("the sitemap is served as XML and lists every page", () -> {
            Client.Reply sitemap = Client.get("/sitemap.xml");
            equal(200, sitemap.status());
            equal("application/xml; charset=utf-8", sitemap.header("Content-Type"));
            for (String path : Server.PAGES.keySet()) {
                contains(sitemap.text(), "<loc>https://codingsqurl.fly.dev" + path + "</loc>");
            }
            contains(sitemap.text(), "<loc>https://codingsqurl.fly.dev/terminal</loc>");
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
            contains(terminal.text(), "<script src=\"gsap.min.js\" defer></script>");
            isTrue(terminal.text().matches("(?s).*<script src=\"motion\\.js\\?v=[0-9a-f]{8}\" defer></script>.*"), "motion.js script");
            isTrue(terminal.text().matches("(?s).*<script src=\"ascii\\.js\\?v=[0-9a-f]{8}\" defer></script>.*"), "ascii.js script");
            isTrue(terminal.text().matches("(?s).*<script src=\"brain\\.js\\?v=[0-9a-f]{8}\" defer></script>.*"), "brain.js script");
            equal(5, terminal.text().split("<script", -1).length - 1);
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
            contains(robots, "Sitemap: https://codingsqurl.fly.dev/sitemap.xml");
        });

        test("the page tells search engines its title, summary and official address", () -> {
            String page = Client.get("/").text();
            contains(page, "<title>coding squrl · Self-Taught Full-Stack Developer</title>");
            contains(page, "<meta name=\"description\" content=\"coding_squrl is a self-taught full-stack developer");
            contains(page, "<link rel=\"canonical\" href=\"https://codingsqurl.fly.dev/\">");
        });

        test("the structured data for Google is valid JSON and names me", () -> {
            String page = Client.get("/").text();
            int start = page.indexOf("<script type=\"application/ld+json\">");
            isTrue(start >= 0, "structured data present");
            String json = page.substring(page.indexOf('>', start) + 1, page.indexOf("</script>", start));
            java.util.Map<?, ?> data = (java.util.Map<?, ?>) Json.parse(json);
            java.util.Map<?, ?> person = (java.util.Map<?, ?>) ((java.util.List<?>) data.get("@graph")).get(0);
            equal("Person", person.get("@type"));
            equal("coding squrl", person.get("name"));
            contains(person.get("sameAs").toString(), "https://github.com/codingsqurl");
        });

        test("nothing else in the repo can be reached, even by name", () -> {
            for (String path : new String[] {"/README.md", "/index.html", "/work.html", "/activity.html", "/contact.html", "/404.html", "/terminal.html", "/Dockerfile",
                    "/fly.toml", "/run.sh", "/CHECKLIST.md", "/server/src/portfolio/Server.java", "/a/b/c"}) {
                equal(404, Client.get(path).status());
            }
        });

        test("missing pages get the 404 page, with inline styles allowed for it alone", () -> {
            Client.Reply missing = Client.get("/nope");
            equal(404, missing.status());
            contains(missing.text(), "<title>Page not found");
            equal(Server.CSP_404, missing.header("Content-Security-Policy"));
            contains(Server.CSP_404, "style-src 'self' 'unsafe-inline'");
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
}
