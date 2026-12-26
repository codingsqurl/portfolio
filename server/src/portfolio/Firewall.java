package portfolio;

import com.sun.net.httpserver.Headers;
import com.sun.net.httpserver.HttpExchange;
import java.net.URI;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * The site's firewall: it looks at every request before the server does and
 * turns away the ones no real visitor would send.
 *
 * It blocks:
 *
 * - Anything other than reading pages (GET and HEAD). The site has no forms,
 *   so nobody needs to send it data.
 * - Requests for a site name that isn't this one, which is how bots that scan
 *   every IP address on the internet find servers.
 * - Absurdly long addresses and requests that carry a body.
 * - Visitors asking for too many pages too fast (rate limiting).
 * - Bots probing for things this site doesn't have, like /wp-login.php or /.env.
 *   Each probe is refused, and an IP address that keeps probing is banned for an hour.
 *   Only the path counts, never what's after the "?": nothing here reads that part, and
 *   an ordinary link like /?ref=wp-blog mustn't get a real visitor turned away.
 *
 * Fly.io already only lets web traffic in (ports 80 and 443), so this covers the
 * part a network firewall can't: what's inside the requests.
 */
final class Firewall {
    private Firewall() {}

    /** A refusal: the status code, a short message, and any extra headers to send. */
    record Refusal(int status, String message, Map<String, String> headers) {
        Refusal(int status, String message) {
            this(status, message, Map.of());
        }
    }

    // The site names this server answers to. To add another one, list it
    // in fly.toml under [env], e.g. ALLOWED_HOSTS = "example.com,www.example.com",
    // or visitors to that domain will be turned away.
    static final Set<String> ALLOWED_HOSTS = allowedHosts();

    static final Set<String> ALLOWED_METHODS = Set.of("GET", "HEAD");
    static final int MAX_URL_LENGTH = 2048;

    // Each visitor gets RATE_BURST requests straight away, then RATE_PER_SECOND more
    // every second. A person reading the page uses a handful; a flood uses thousands.
    static final double RATE_BURST = 60;
    static final double RATE_PER_SECOND = 2;

    static final long BAN_SECONDS = 60 * 60; // 1 hour
    // A ban takes this many probes, with no more than PROBE_MEMORY seconds between them. A
    // person might hit one by accident (a mistyped address, an old bookmark); a scanner
    // sends dozens in a row.
    static final int PROBES_BEFORE_BAN = 3;
    static final long PROBE_MEMORY = 60 * 10; // 10 minutes

    // Addresses only an attack bot asks for: WordPress and PHP admin pages, leaked
    // secrets and git folders, and paths that try to climb out of the site folder.
    static final Pattern PROBE = Pattern.compile(
            "(\\.php|\\.aspx?|\\.cgi|\\.env|\\.git|\\.svn|\\.htaccess|\\.htpasswd|wp-|wordpress|phpmyadmin"
                    + "|xmlrpc|/admin|/cgi-bin|/vendor/|/actuator|\\.\\.|%2e%2e)",
            Pattern.CASE_INSENSITIVE);

    // Fly.io's health check comes from inside Fly, without the site's name.
    static final Set<String> EXEMPT_PATHS = Set.of("/healthz");

    // Visitor IP -> {tokens left, when they were last topped up}.
    private static final Map<String, double[]> buckets = new HashMap<>();
    // Visitor IP -> {probes so far, when the last one was}.
    private static final Map<String, double[]> probes = new HashMap<>();
    // Visitor IP -> when their ban ends.
    private static final Map<String, Double> banned = new HashMap<>();
    private static double nextCleanup = 0;

    private static Set<String> allowedHosts() {
        Set<String> hosts = new HashSet<>(Set.of(
                "codingsqurl.com", "www.codingsqurl.com", "codingsqurl.fly.dev", "localhost", "127.0.0.1"));
        String extra = System.getenv("ALLOWED_HOSTS");
        if (extra != null) {
            for (String host : extra.split(",")) {
                if (!host.isBlank()) {
                    hosts.add(host.strip().toLowerCase());
                }
            }
        }
        return Set.copyOf(hosts);
    }

    static String clientIp(HttpExchange exchange) {
        // Fly.io's front door puts the visitor's real address in Fly-Client-IP and
        // replaces any copy the visitor sends, so there it can't be faked. Anywhere
        // else there's no front door, and anyone can send that header with any
        // address in it: to slip past the rate limit, or to get someone else banned.
        // So it's only believed when the server is really running on Fly.
        if (behindFly()) {
            String fly = exchange.getRequestHeaders().getFirst("Fly-Client-IP");
            if (fly != null && !fly.isEmpty()) {
                return fly;
            }
        }
        return exchange.getRemoteAddress().getAddress().getHostAddress();
    }

    /**
     * True when running on a Fly.io machine, which always sets FLY_APP_NAME. The tests
     * set -Dportfolio.behindFly=true to stand in for that, since they send the header
     * to act as many different visitors.
     */
    static boolean behindFly() {
        String app = System.getenv("FLY_APP_NAME");
        return (app != null && !app.isEmpty()) || Boolean.getBoolean("portfolio.behindFly");
    }

    private static double now() {
        return System.nanoTime() / 1e9;
    }

    private static boolean rateLimited(String ip, double now) {
        double[] bucket = buckets.computeIfAbsent(ip, k -> new double[] {RATE_BURST, now});
        bucket[0] = Math.min(RATE_BURST, bucket[0] + (now - bucket[1]) * RATE_PER_SECOND);
        bucket[1] = now;
        if (bucket[0] < 1) {
            return true;
        }
        bucket[0] -= 1;
        return false;
    }

    /** Forgets visitors who've gone quiet and bans that have run out, so memory can't fill up. */
    private static void cleanup(double now) {
        if (now < nextCleanup) {
            return;
        }
        nextCleanup = now + 60;
        double full = RATE_BURST / RATE_PER_SECOND; // after this long, a visitor's bucket is full again
        buckets.values().removeIf(bucket -> now - bucket[1] > full);
        probes.values().removeIf(probe -> now - probe[1] > PROBE_MEMORY);
        banned.values().removeIf(until -> until <= now);
    }

    /** Remembers a probe, and bans the visitor if they've sent too many. */
    private static void countProbe(String ip, double now) {
        double[] probe = probes.computeIfAbsent(ip, k -> new double[] {0, now});
        if (now - probe[1] > PROBE_MEMORY) {
            probe[0] = 0; // the last one was a while ago, so start again
        }
        probe[0]++;
        probe[1] = now;
        if (probe[0] >= PROBES_BEFORE_BAN) {
            probes.remove(ip);
            banned.put(ip, now + BAN_SECONDS);
        }
    }

    /** Returns a refusal turning the request away, or null to let it through. */
    static synchronized Refusal check(HttpExchange exchange) {
        URI uri = exchange.getRequestURI();
        String path = uri.getPath();
        if (EXEMPT_PATHS.contains(path)) {
            return null;
        }

        double now = now();
        cleanup(now);
        String ip = clientIp(exchange);

        if (banned.getOrDefault(ip, 0.0) > now) {
            return new Refusal(403, "Forbidden");
        }

        // Check both the address as sent and as decoded, so %-tricks can't hide a probe.
        String query = uri.getRawQuery() == null ? "" : uri.getRawQuery();
        String asSent = uri.getRawPath() + "?" + query;
        if (PROBE.matcher(uri.getRawPath()).find() || PROBE.matcher(path).find()) {
            // Another site can make a visitor's browser ask for /.env (as a hidden picture, say).
            // Browsers label those requests, so they're refused but never count towards a ban.
            if (!"cross-site".equals(exchange.getRequestHeaders().getFirst("Sec-Fetch-Site"))) {
                countProbe(ip, now);
            }
            return new Refusal(403, "Forbidden");
        }

        if (!ALLOWED_METHODS.contains(exchange.getRequestMethod())) {
            return new Refusal(405, "Method Not Allowed", Map.of("Allow", "GET, HEAD"));
        }

        Headers headers = exchange.getRequestHeaders();
        String host = headers.getFirst("Host") == null ? "" : headers.getFirst("Host");
        int colon = host.lastIndexOf(':');
        if (colon >= 0) {
            host = host.substring(0, colon);
        }
        if (!ALLOWED_HOSTS.contains(host.toLowerCase())) {
            return new Refusal(421, "Misdirected Request");
        }

        if (("http://" + headers.getFirst("Host") + asSent).length() > MAX_URL_LENGTH) {
            return new Refusal(414, "URI Too Long");
        }

        String length = headers.getFirst("Content-Length");
        if ((length != null && !length.equals("0")) || headers.containsKey("Transfer-Encoding")) {
            return new Refusal(413, "Content Too Large");
        }

        if (rateLimited(ip, now)) {
            return new Refusal(429, "Too Many Requests", Map.of("Retry-After", "30"));
        }

        return null;
    }
}
