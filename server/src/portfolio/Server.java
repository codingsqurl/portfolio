package portfolio;

import com.sun.net.httpserver.Headers;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.io.PrintWriter;
import java.io.StringWriter;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.MessageDigest;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Arrays;
import java.util.Base64;
import java.util.HashMap;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.zip.GZIPOutputStream;

/**
 * The portfolio's web server.
 *
 * It serves the site's files, fills in the GitHub project cards and contribution
 * graph, and adds the security and caching rules to every response. It's built
 * only from what comes with Java, with no framework or libraries.
 *
 * Run it locally from the repo folder with:
 *
 *     ./run.sh
 *
 * then open http://127.0.0.1:8000
 */
public final class Server {
    private Server() {}

    // The folder holding index.html, style.css and the rest. It's the folder the
    // server is started from, unless SITE_DIR says otherwise.
    static final Path SITE = Path.of(envOr("SITE_DIR", System.getProperty("user.dir")));

    // Only these files are ever served. Everything else in the repo (README, notes,
    // the server's own code) stays private, even if someone guesses its name.
    // The number is how many seconds a browser may keep its copy.
    static final Map<String, Integer> PUBLIC_FILES = Map.ofEntries(
            Map.entry("style.css", 60 * 10),           // 10 minutes (the pages carry their own copy, see finish)
            // The pages ask for the scripts by fingerprint, and those are kept for a year (see
            // file). These times are for any other address, like the 404 page's ascii.js.
            Map.entry("consent.js", 60 * 60),          // 1 hour, so fixes reach visitors quickly
            Map.entry("motion.js", 60 * 60),           // 1 hour
            Map.entry("tabs.js", 60 * 60),             // 1 hour (the instant tabs)
            Map.entry("ascii.js", 60 * 60),            // 1 hour (the ASCII art)
            Map.entry("brain.js", 60 * 60),            // 1 hour (the agent's answers)
            Map.entry("network.js", 60 * 60),          // 1 hour (the project network)
            Map.entry("gsap.min.js", 60 * 60 * 24),    // 1 day (the GSAP animation library)
            Map.entry("favicon.svg", 60 * 60 * 24),    // 1 day
            Map.entry("favicon.ico", 60 * 60 * 24),    // 1 day (older browsers ask for this one)
            Map.entry("apple-touch-icon.png", 60 * 60 * 24), // 1 day (iPhone home screens)
            Map.entry("icon-192.png", 60 * 60 * 24),   // 1 day (Android, named in the manifest)
            Map.entry("icon-512.png", 60 * 60 * 24),
            Map.entry("site.webmanifest", 60 * 60 * 24),
            Map.entry("og-image.png", 60 * 60 * 24),   // 1 day
            Map.entry("case-woodchuckers.webp", 60 * 60 * 24), // 1 day (the case studies' pictures)
            Map.entry("case-eande.webp", 60 * 60 * 24),
            Map.entry("case-portfolio.webp", 60 * 60 * 24),
            Map.entry("qp-day.webp", 60 * 60 * 24),       // 1 day (Quiet Professional's screenshots)
            Map.entry("qp-night.webp", 60 * 60 * 24),
            Map.entry("qp-gunsmith.webp", 60 * 60 * 24),
            Map.entry("resume.pdf", 60 * 60),          // 1 hour, so a new one reaches people quickly
            Map.entry("squirrel.png", 60 * 60 * 24),   // 1 day (the intro's squirrel)
            Map.entry("robots.txt", 60 * 60 * 24),     // 1 day
            Map.entry("sitemap.xml", 60 * 60 * 24),    // 1 day
            Map.entry("plex-mono.woff2", 60 * 60 * 24 * 30)); // 30 days (fonts never change)

    // The pages of the site, and the file each one is. They're kept ready to send, with the
    // latest from GitHub in them (see LivePages). The terminal page has no GitHub data, so
    // it's sent on its own (see terminal). A new page goes here, in sitemap.xml, in the tabs
    // and in the Dockerfile.
    static final Map<String, String> PAGES = orderedMap(
            "/", "index.html",
            "/work", "work.html",
            "/activity", "activity.html",
            "/resume", "resume.html",
            "/contact", "contact.html");

    static final Map<String, String> CONTENT_TYPES = Map.ofEntries(
            Map.entry("svg", "image/svg+xml"),
            Map.entry("png", "image/png"),
            Map.entry("woff2", "font/woff2"),
            Map.entry("txt", "text/plain; charset=utf-8"),
            Map.entry("xml", "application/xml; charset=utf-8"),
            Map.entry("css", "text/css; charset=utf-8"),
            Map.entry("js", "text/javascript; charset=utf-8"),
            Map.entry("html", "text/html; charset=utf-8"),
            Map.entry("ico", "image/x-icon"),
            Map.entry("webp", "image/webp"),
            Map.entry("webmanifest", "application/manifest+json"),
            Map.entry("pdf", "application/pdf"));

    // How often to ask GitHub for the latest repos and contribution graph, and how soon to
    // try again if it fails. Every 10 minutes keeps the graph close to GitHub's own, and is
    // 6 requests an hour, well inside GitHub's limit of 60 without a token.
    static final long REFRESH = 60 * 10;        // 10 minutes
    static final long RETRY = 60 * 2;           // 2 minutes

    // The browser's safety rules: only load files from this site, run only this site's own
    // script (consent.js) plus Google Analytics, and never let another site show this one
    // inside a frame. Google's script only loads after a visitor accepts the cookie banner;
    // the Google domains below are the ones GA4 needs to load and send page views.
    static final String GA_SCRIPT = "https://www.googletagmanager.com";
    static final String GA_HOSTS = "https://*.google-analytics.com https://*.analytics.google.com https://*.googletagmanager.com";
    // The agent pane's AI (agent/worker.js on Cloudflare). The page may send typed questions
    // there and nowhere else; it must match the agent-endpoint meta tag in each page.
    // Empty means no AI: the pane answers from the site's own pages (brain.js).
    static final String AGENT_ORIGIN = "";
    static final String CSP = "default-src 'self'; img-src 'self' data: " + GA_HOSTS + "; style-src 'self'; "
            + "script-src 'self' " + GA_SCRIPT + "; connect-src 'self' " + GA_HOSTS
            + (AGENT_ORIGIN.isEmpty() ? "" : " " + AGENT_ORIGIN) + "; "
            + "object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
    // The four main pages and the terminal page carry the stylesheet inside them. Each one's
    // policy names the fingerprint of exactly that text (see finish), so no other inline
    // styles can run.
    // theme.js is inside every page as well, and allowed the same way.
    // The 404 and 500 pages keep their styles inside themselves, so they need inline styles allowed.
    static final String CSP_OWN_STYLES = CSP.replace("style-src 'self'", "style-src 'self' 'unsafe-inline'");

    // Only this server sends these. The live site is on GitHub Pages, which can't: there they
    // come from a Cloudflare rule, once it's switched on. docs/cloudflare.md has that copy, and a
    // test fails if the two differ. After a change, update the rule in Cloudflare too.
    static final Map<String, String> SECURITY_HEADERS = orderedMap(
            "Content-Security-Policy", CSP,
            "X-Content-Type-Options", "nosniff",
            "Referrer-Policy", "strict-origin-when-cross-origin",
            "Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
            "Cross-Origin-Opener-Policy", "same-origin",
            // Stop other sites embedding this site's files (images, CSS) from their pages.
            "Cross-Origin-Resource-Policy", "same-origin",
            // includeSubDomains covers everything under codingsqurl.com, so any subdomain has to work
            // on https too. Add "; preload" only once you submit the domain to hstspreload.org.
            "Strict-Transport-Security", "max-age=31536000; includeSubDomains");

    // Text responses at least this big are squashed before sending, so pages download faster.
    static final int GZIP_MIN_SIZE = 500;

    // With -Dportfolio.offline=true the server never calls GitHub and shows the cards and
    // graph saved in the HTML files. The tests use it so they don't depend on the internet.
    static final boolean OFFLINE = Boolean.getBoolean("portfolio.offline");
    // With -Dportfolio.quiet=true the server doesn't log each request, so test output stays readable.
    static final boolean QUIET = Boolean.getBoolean("portfolio.quiet");
    // DEV=1 (./run.sh dev) is for working on the site: the pages are rebuilt from
    // their files on every request (with the saved cards and graph, so no GitHub calls), and
    // browsers are told to check for a newer copy of every file, so a refresh shows your
    // latest save. The security headers stay the same, so you test what goes live.
    static final boolean DEV = "1".equals(System.getenv("DEV"));

    public static void main(String[] args) throws IOException {
        int port = Integer.parseInt(envOr("PORT", "8080"));
        String host = envOr("HOST", "0.0.0.0");

        HttpServer server = start(host, port);
        // When the host stops the server, let requests in progress finish (up to a second).
        Runtime.getRuntime().addShutdownHook(new Thread(() -> server.stop(1)));
        System.out.println("serving " + SITE + " on http://" + host + ":" + port
                + (DEV ? " (dev mode: edits show on refresh)" : ""));
    }

    /**
     * Closes a slow-request (slowloris) attack. Java's built-in HttpServer otherwise lets a
     * connection send its request, or read its reply, forever — so a bot can open many
     * connections and dribble a byte at a time to tie the server up. These caps give each
     * request 20 seconds to arrive and each reply 30 to be read, and limit how many and how
     * large the headers can be. They're system properties the server reads as it starts, so
     * this must run before the first HttpServer call. Set here rather than on the command line
     * so there's one place to keep them and the tests can check them.
     */
    static void harden() {
        setIfUnset("sun.net.httpserver.maxReqTime", "20");        // seconds to send the request
        setIfUnset("sun.net.httpserver.maxRspTime", "30");        // seconds to read the reply
        setIfUnset("sun.net.httpserver.maxReqHeaders", "50");     // a browser sends ~15
        setIfUnset("sun.net.httpserver.maxReqHeaderSize", "16384"); // 16 KB of headers is plenty
    }

    private static void setIfUnset(String name, String value) {
        if (System.getProperty(name) == null) {
            System.setProperty(name, value);
        }
    }

    /** Starts the server. Port 0 picks any free port, which the tests use. */
    static HttpServer start(String host, int port) throws IOException {
        harden();
        HttpServer server = HttpServer.create(new InetSocketAddress(host, port), 0);
        server.createContext("/", Server::handle);
        // A lightweight thread for each request, so one slow visitor can't hold up the rest.
        server.setExecutor(Executors.newVirtualThreadPerTaskExecutor());
        server.start();
        // Fetch from GitHub now, so it's likely ready by the time the first visitor arrives.
        if (!DEV) Live.PAGES.refreshIfStale();
        return server;
    }

    /** Decides what to send. It's a field so the tests can swap in one that breaks. */
    interface Router {
        int route(HttpExchange exchange) throws IOException;
    }
    static volatile Router router = Server::route;

    static void handle(HttpExchange exchange) {
        long started = System.nanoTime();
        int status = 500;
        try {
            Firewall.Refusal refusal = Firewall.check(exchange);
            if (refusal != null) {
                status = refusal.status();
                send(exchange, status, plain(refusal.message()), CONTENT_TYPES.get("txt"),
                        withNoStore(refusal.headers()));
            } else {
                status = router.route(exchange);
            }
        } catch (Exception error) {
            status = 500;
            // The whole stack trace, so the log says where it broke and not just that it did.
            logError("error handling " + printable(exchange.getRequestURI().toString()), error);
            try {
                sendError(exchange);
            } catch (IOException ignored) {
                // The visitor has already gone, or the reply had already started.
            }
        } finally {
            exchange.close();
            if (!QUIET) {
                System.out.println(logLine(Instant.now(), Firewall.clientIp(exchange), exchange.getRequestMethod(),
                        exchange.getRequestURI().getRawPath(), status, (System.nanoTime() - started) / 1_000_000,
                        exchange.getRequestHeaders().getFirst("User-Agent")));
            }
        }
    }

    /** One line for the log: when, who, what they asked for, the answer, how long it took, and with what. */
    static String logLine(Instant when, String ip, String method, String path, int status, long millis, String userAgent) {
        return when.truncatedTo(ChronoUnit.MILLIS) + " " + ip + " \"" + method + " " + printable(path) + "\" " + status
                + " " + millis + "ms \"" + printable(userAgent == null ? "-" : userAgent) + "\"";
    }

    /** Visitors choose this text, so it can't be allowed to fake log lines, or fill the log. */
    static String printable(String text) {
        String safe = String.valueOf(text).replaceAll("[^\\x20-\\x7e]", "?").replace('"', '\'');
        return safe.length() <= 300 ? safe : safe.substring(0, 300) + "...";
    }

    static void logError(String what, Exception error) {
        if (QUIET) return;
        StringWriter trace = new StringWriter();
        error.printStackTrace(new PrintWriter(trace, true));
        System.err.println(Instant.now().truncatedTo(ChronoUnit.MILLIS) + " " + what + "\n" + trace.toString().stripTrailing());
    }

    /** The "something broke" page. If even that can't be read, a plain line of text will do. */
    private static void sendError(HttpExchange exchange) throws IOException {
        // Whatever the failed reply had set (a type, a cache time) doesn't describe this one.
        exchange.getResponseHeaders().clear();
        Ready page;
        try {
            page = ownStyles("500.html");
        } catch (RuntimeException missing) {
            send(exchange, 500, plain("Internal Server Error"), CONTENT_TYPES.get("txt"), withNoStore(Map.of()));
            return;
        }
        send(exchange, 500, plain(page.html()), CONTENT_TYPES.get("html"),
                withNoStore(Map.of("Content-Security-Policy", page.csp())));
    }

    /** Sends the right page for the address, and returns the status code it sent. */
    static int route(HttpExchange exchange) throws IOException {
        String path = exchange.getRequestURI().getPath();
        String method = exchange.getRequestMethod();

        if (path.equals("/healthz")) {
            // Fly.io calls this to check the server is up. It skips the firewall, so check the method here.
            if (!method.equals("GET") && !method.equals("HEAD")) {
                send(exchange, 405, plain("Method Not Allowed"), CONTENT_TYPES.get("txt"), Map.of("Allow", "GET, HEAD"));
                return 405;
            }
            send(exchange, 200, plain("ok"), CONTENT_TYPES.get("txt"), Map.of("Cache-Control", "no-store"));
            return 200;
        }
        if (PAGES.containsKey(path)) {
            return page(exchange, path);
        }
        if (path.equals("/terminal")) {
            return terminal(exchange);
        }
        String home = pageMeant(path);
        if (home != null) {
            // Send them to the page's one real address, keeping anything after the "?".
            String query = exchange.getRequestURI().getRawQuery();
            send(exchange, 301, plain("Moved to " + home), CONTENT_TYPES.get("txt"),
                    Map.of("Location", query == null ? home : home + "?" + query, "Cache-Control", "public, max-age=3600"));
            return 301;
        }

        String name = path.isEmpty() ? "" : path.substring(1);
        if (PUBLIC_FILES.containsKey(name)) {
            return file(exchange, name);
        }

        Ready missing = ownStyles("404.html");
        send(exchange, 404, plain(missing.html()), CONTENT_TYPES.get("html"),
                Map.of("Content-Security-Policy", missing.csp(), "Cache-Control", "no-cache"));
        return 404;
    }

    /** The page someone meant by /work/ or /work.html (or /index.html), or null if there isn't one. */
    static String pageMeant(String path) {
        String plain = path.replaceFirst("(/|\\.html)$", "");
        if (plain.equals("/index")) return "/";
        boolean page = plain.length() > 1 && (PAGES.containsKey(plain) || plain.equals("/terminal"));
        return page && !plain.equals(path) ? plain : null;
    }

    /**
     * Sends one of the public files. An address with the file's current fingerprint in it
     * (motion.js?v=1a2b3c4d) always means exactly these contents, so browsers can keep it for
     * a year. Any other address is kept for the time in PUBLIC_FILES, and after that the ETag
     * lets the browser ask "has it changed?" instead of downloading it again.
     */
    static int file(HttpExchange exchange, String name) throws IOException {
        byte[] body = publicFile(name);
        String version = fingerprint(body);
        String cache = DEV ? "no-cache"
                : ("v=" + version).equals(exchange.getRequestURI().getRawQuery()) ? "public, max-age=31536000, immutable"
                : "public, max-age=" + PUBLIC_FILES.get(name);
        Map<String, String> headers = Map.of("Cache-Control", cache, "ETag", "\"" + version + "\"");
        if (unchanged(exchange, headers.get("ETag"))) {
            send(exchange, 304, null, null, headers);
            return 304;
        }
        send(exchange, 200, body, contentType(name), headers);
        return 200;
    }

    /** Whether the browser already has this version. It may list several, and mark them W/ for "weak". */
    static boolean unchanged(HttpExchange exchange, String etag) {
        String has = exchange.getRequestHeaders().getFirst("If-None-Match");
        if (has == null) return false;
        for (String one : has.split(",")) {
            String tag = one.strip();
            if (tag.equals("*") || tag.equals(etag) || tag.equals("W/" + etag)) return true;
        }
        return false;
    }

    // ---------- The pages ----------

    /** A page's file with the latest from GitHub in it. A page without a place for the
     *  project cards or the graph (their marker comments) is left as it is. The home page
     *  shows only the newest few projects. */
    static String withCards(String file, String page, List<Map<String, Object>> repos) {
        return Projects.insertCards(page, file.equals("index.html") ? Projects.newest(repos) : repos);
    }

    /** Where the live data comes from. The real one is GitHub; the tests use pretend ones. */
    interface Source {
        List<Map<String, Object>> repos() throws Exception;
        Contributions.Calendar calendar() throws Exception;
    }
    static final Source GITHUB = new Source() {
        public List<Map<String, Object>> repos() throws Exception { return Projects.fetchRepos(); }
        public Contributions.Calendar calendar() throws Exception { return Contributions.fetchCalendar(); }
    };

    /**
     * Keeps a ready-made copy of every page, with fresh project cards, the
     * contribution graph and the stylesheet filled in. They're rebuilt together, so one
     * visit to GitHub covers them all.
     *
     * Nobody ever waits for GitHub. When the copies get stale, whoever asks next gets the
     * copy there is, straight away, and a new one is made in the background for the visitors
     * after them ("stale while revalidate"). If GitHub can't be reached, the last good answer
     * stays up; before there's been one, it's the cards and graph saved in the HTML files.
     */
    static final class LivePages {
        private final Source source; // null means never ask: just use what's in the files
        private final long refreshNanos;
        private final long retryNanos;
        private volatile Map<String, Ready> ready;
        private volatile long nextRefresh;
        private final AtomicBoolean refreshing = new AtomicBoolean();
        // GitHub's last good answers. Only the one background refresh at a time touches these.
        private List<Map<String, Object>> repos;
        private Contributions.Calendar calendar;

        LivePages(Source source, long refreshSeconds, long retrySeconds) {
            this.source = source;
            this.refreshNanos = refreshSeconds * 1_000_000_000L;
            this.retryNanos = retrySeconds * 1_000_000_000L;
            this.ready = build();
            this.nextRefresh = System.nanoTime(); // due straight away
        }

        Ready get(String path) {
            if (DEV) {
                return build().get(path);
            }
            refreshIfStale();
            return ready.get(path);
        }

        /** Starts a refresh in the background if one is due and nobody has started it yet. */
        void refreshIfStale() {
            if (System.nanoTime() - nextRefresh < 0 || !refreshing.compareAndSet(false, true)) {
                return;
            }
            Thread.ofVirtual().start(() -> {
                boolean worked = false;
                try {
                    worked = refresh();
                } catch (Exception error) {
                    logError("couldn't rebuild the pages, so the old ones stay up", error);
                } finally {
                    nextRefresh = System.nanoTime() + (worked ? refreshNanos : retryNanos);
                    refreshing.set(false);
                }
            });
        }

        /** Asks GitHub, rebuilds the pages, and says whether GitHub answered everything. */
        private boolean refresh() {
            boolean worked = true;
            if (source != null) {
                try {
                    repos = source.repos();
                } catch (Exception error) {
                    worked = false;
                    logError("couldn't reach GitHub, so the last project cards stay up", error);
                }
                try {
                    calendar = source.calendar();
                } catch (Exception error) {
                    worked = false;
                    logError("couldn't load the contribution graph, so the last one stays up", error);
                }
            }
            ready = build();
            return worked;
        }

        private Map<String, Ready> build() {
            Map<String, Ready> built = new HashMap<>();
            PAGES.forEach((path, file) -> {
                String page = new String(read(SITE.resolve(file)), StandardCharsets.UTF_8);
                if (repos != null) page = withCards(file, page, repos);
                if (calendar != null) page = Contributions.insertGraph(page, calendar);
                built.put(path, finish(page));
            });
            return Map.copyOf(built);
        }
    }

    /** The one copy the server uses. In a class of its own so it's made when it's first needed,
     *  after everything it's built from (the scripts' list, the policy) is ready. */
    private static final class Live {
        static final LivePages PAGES = new LivePages(OFFLINE || DEV ? null : GITHUB, REFRESH, RETRY);
    }

    static int page(HttpExchange exchange, String path) throws IOException {
        return sendPage(exchange, Live.PAGES.get(path));
    }

    static int sendPage(HttpExchange exchange, Ready ready) throws IOException {
        // "no-cache" means the browser keeps a copy but checks with us before using it.
        // If nothing changed, we answer "304 Not Modified" and it reuses its copy.
        Map<String, String> headers = Map.of("Cache-Control", "no-cache", "ETag", ready.etag(),
                "Content-Security-Policy", ready.csp());
        if (unchanged(exchange, ready.etag())) {
            send(exchange, 304, null, null, headers);
            return 304;
        }
        send(exchange, 200, ready.html().getBytes(StandardCharsets.UTF_8), CONTENT_TYPES.get("html"), headers);
        return 200;
    }

    // ---------- The terminal page ----------

    /**
     * Sends terminal.html, finished like the other pages. It has no GitHub data in it, so
     * there's nothing to keep fresh: it's read as it is.
     */
    static int terminal(HttpExchange exchange) throws IOException {
        return sendPage(exchange, finish(new String(read(SITE.resolve("terminal.html")), StandardCharsets.UTF_8)));
    }

    // ---------- Making the pages quick to show ----------

    /** A page ready to send, the fingerprint browsers use to ask if it's changed, and the
     *  security policy that allows the stylesheet inside it. */
    record Ready(String html, String etag, String csp) {}

    // Where each page asks for the stylesheet, and what goes there instead. The preload tells
    // the browser to fetch the font now, rather than when it first meets text that uses it.
    static final String STYLE_LINK = "<link rel=\"stylesheet\" href=\"style.css\">";
    static final String FONT_PRELOAD =
            "<link rel=\"preload\" href=\"plex-mono.woff2\" as=\"font\" type=\"font/woff2\" crossorigin>";

    /**
     * The last step for every page, so it shows as soon as it arrives:
     *
     * - The stylesheet goes inside the page. As a file of its own, a phone had to ask for it
     *   and wait for the answer before it could show anything.
     * - theme.js goes inside too, before the styles, so the colours the visitor chose are
     *   there from the first thing drawn. The policy names its fingerprint, like the styles'.
     * - The font is asked for straight away.
     * - The comments come out (see Minify), so there's less to download.
     * - Each script's address gets a fingerprint of the file (motion.js?v=...), so browsers can
     *   keep it for a year and still get the new one the moment it changes (see file).
     *
     * The project cards and the graph have to be in already, since they find their place by
     * the page's comments.
     */
    static Ready finish(String page) {
        String css = new String(publicFile("style.css"), StandardCharsets.UTF_8);
        page = Minify.html(page).replace(STYLE_LINK, FONT_PRELOAD + "\n    <style>" + css + "</style>");
        for (String script : SCRIPTS) {
            String version = fingerprint(publicFile(script));
            page = page.replace("src=\"" + script + "\"", "src=\"" + script + "?v=" + version + "\"");
        }
        page = withTheme(page, "theme.js");
        String etag = "\"" + sha256(page.getBytes(StandardCharsets.UTF_8)).substring(0, 16) + "\"";
        String csp = allowTheme(CSP).replace("style-src 'self'", "style-src 'self' " + allowed(css));
        return new Ready(page, etag, csp);
    }

    /** The 404 or 500 page, which has its own styles in it already and only needs theme.js. */
    static Ready ownStyles(String file) {
        String page = withTheme(new String(read(SITE.resolve(file)), StandardCharsets.UTF_8), "/theme.js");
        return new Ready(page, null, allowTheme(CSP_OWN_STYLES));
    }

    private static String theme() {
        return new String(publicFile("theme.js"), StandardCharsets.UTF_8);
    }

    private static String withTheme(String page, String address) {
        return page.replace("<script src=\"" + address + "\"></script>", "<script>" + theme() + "</script>");
    }

    /** The policy, also letting theme.js run from inside the page: that exact text and no other. */
    private static String allowTheme(String policy) {
        return policy.replace("script-src 'self'", "script-src 'self' " + allowed(theme()));
    }

    /** How a policy names a piece of a page: by its fingerprint. */
    private static String allowed(String text) {
        return "'sha256-" + Base64.getEncoder().encodeToString(digest(text.getBytes(StandardCharsets.UTF_8))) + "'";
    }

    static final String[] SCRIPTS =
            {"gsap.min.js", "motion.js", "tabs.js", "ascii.js", "brain.js", "consent.js", "network.js"};

    /** A short code that changes whenever the contents do. */
    static String fingerprint(byte[] body) {
        return sha256(body).substring(0, 8);
    }

    /** A public file as it's sent: the site's own styles and scripts go without their comments. */
    static byte[] publicFile(String name) {
        byte[] file = read(SITE.resolve(name));
        boolean css = name.endsWith(".css");
        boolean js = name.endsWith(".js") && !name.endsWith(".min.js"); // GSAP comes small already
        if (!css && !js) return file;
        // Kept until the file changes, so it isn't worked out again for every visitor.
        Small small = SMALL.get(name);
        if (small == null || !Arrays.equals(small.from(), file)) {
            String text = new String(file, StandardCharsets.UTF_8);
            small = new Small(file, (css ? Minify.css(text) : Minify.js(text)).getBytes(StandardCharsets.UTF_8));
            SMALL.put(name, small);
        }
        return small.to();
    }

    private record Small(byte[] from, byte[] to) {}
    private static final Map<String, Small> SMALL = new ConcurrentHashMap<>();

    // ---------- Sending responses ----------

    /** Sends a response with the security headers, squashing text when the browser allows it. */
    static void send(HttpExchange exchange, int status, byte[] body, String contentType, Map<String, String> extra)
            throws IOException {
        Headers headers = exchange.getResponseHeaders();
        extra.forEach(headers::set);
        // The page's own headers win; the security headers fill in the rest.
        SECURITY_HEADERS.forEach((name, value) -> {
            if (!headers.containsKey(name)) {
                headers.set(name, value);
            }
        });
        if (contentType != null) {
            headers.set("Content-Type", contentType);
        }

        if (body == null) {
            exchange.sendResponseHeaders(status, -1);
            return;
        }

        boolean text = contentType != null && (contentType.startsWith("text/") || contentType.startsWith("image/svg"));
        if (text) {
            headers.set("Vary", "Accept-Encoding");
            String accepts = exchange.getRequestHeaders().getFirst("Accept-Encoding");
            if (body.length >= GZIP_MIN_SIZE && acceptsGzip(accepts)) {
                body = gzip(body);
                headers.set("Content-Encoding", "gzip");
            }
        }

        if (exchange.getRequestMethod().equals("HEAD")) {
            // A HEAD request gets the headers it would have got, but no body.
            headers.set("Content-Length", String.valueOf(body.length));
            exchange.sendResponseHeaders(status, -1);
            return;
        }
        exchange.sendResponseHeaders(status, body.length);
        try (OutputStream out = exchange.getResponseBody()) {
            out.write(body);
        }
    }

    /**
     * Whether an Accept-Encoding header allows gzip. "gzip;q=0" means "anything but gzip", and
     * "*" means "anything I didn't mention".
     */
    static boolean acceptsGzip(String accepts) {
        if (accepts == null) return false;
        Boolean any = null;
        for (String part : accepts.toLowerCase(Locale.ROOT).split(",")) {
            String[] pieces = part.strip().split("\\s*;\\s*");
            boolean wanted = true;
            for (int i = 1; i < pieces.length; i++) {
                if (pieces[i].matches("q\\s*=\\s*0(\\.0*)?")) wanted = false;
            }
            if (pieces[0].equals("gzip") || pieces[0].equals("x-gzip")) return wanted;
            if (pieces[0].equals("*")) any = wanted;
        }
        return any != null && any;
    }

    // ---------- Small helpers ----------

    static byte[] plain(String text) {
        return text.getBytes(StandardCharsets.UTF_8);
    }

    static Map<String, String> withNoStore(Map<String, String> headers) {
        Map<String, String> all = new LinkedHashMap<>(headers);
        all.put("Cache-Control", "no-store");
        return all;
    }

    static String contentType(String name) {
        return CONTENT_TYPES.getOrDefault(name.substring(name.lastIndexOf('.') + 1), "application/octet-stream");
    }

    static byte[] read(Path path) {
        try {
            return Files.readAllBytes(path);
        } catch (IOException error) {
            throw new IllegalStateException("couldn't read " + path, error);
        }
    }

    static byte[] gzip(byte[] body) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream(body.length / 3);
        try (GZIPOutputStream zip = new GZIPOutputStream(out)) {
            zip.write(body);
        }
        return out.toByteArray();
    }

    static String sha256(byte[] data) {
        return HexFormat.of().formatHex(digest(data));
    }

    static byte[] digest(byte[] data) {
        try {
            return MessageDigest.getInstance("SHA-256").digest(data);
        } catch (Exception error) {
            throw new IllegalStateException(error);
        }
    }

    static String envOr(String name, String fallback) {
        String value = System.getenv(name);
        return value == null || value.isEmpty() ? fallback : value;
    }

    /** A map that keeps the order its entries were given in. */
    static Map<String, String> orderedMap(String... namesAndValues) {
        Map<String, String> map = new LinkedHashMap<>();
        for (int i = 0; i < namesAndValues.length; i += 2) {
            map.put(namesAndValues[i], namesAndValues[i + 1]);
        }
        return map;
    }
}
