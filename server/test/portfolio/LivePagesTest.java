package portfolio;

import static portfolio.Check.contains;
import static portfolio.Check.equal;
import static portfolio.Check.isTrue;
import static portfolio.Check.lacks;
import static portfolio.Check.section;
import static portfolio.Check.test;

import java.util.List;
import java.util.Map;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.atomic.AtomicInteger;

/** The pages' live data: nobody waits for GitHub, and a GitHub failure never spoils a page. */
final class LivePagesTest {
    private LivePagesTest() {}

    /** A pretend GitHub whose answers each test chooses. */
    private static class Pretend implements Server.Source {
        final AtomicInteger asked = new AtomicInteger();
        volatile String name = "first";
        volatile boolean down = false;
        volatile CountDownLatch hold = new CountDownLatch(0);

        public List<Map<String, Object>> repos() throws Exception {
            asked.incrementAndGet();
            hold.await();
            if (down) throw new IllegalStateException("GitHub is down");
            return Projects.parseRepos("[{\"name\": \"" + name + "\", \"description\": \"x\", \"html_url\": "
                    + "\"https://x.example\", \"pushed_at\": \"2026-01-01T00:00:00Z\"}]");
        }

        public Contributions.Calendar calendar() throws Exception {
            throw new IllegalStateException("no graph in this test");
        }
    }

    static void run() {
        section("Live pages");

        test("visitors get the saved page at once while GitHub is slow, then the fresh one", () -> {
            Pretend github = new Pretend();
            github.hold = new CountDownLatch(1);
            var pages = new Server.LivePages(github, 600, 600);
            long start = System.nanoTime();
            String saved = pages.get("/work").html();
            isTrue(System.nanoTime() - start < 1_000_000_000L, "didn't wait for GitHub");
            contains(saved, "<h3>portfolio</h3>");
            github.hold.countDown();
            waitFor(pages, "<h3>first</h3>");
        });

        test("however many visitors arrive at once, GitHub is only asked once", () -> {
            Pretend github = new Pretend();
            github.hold = new CountDownLatch(1);
            var pages = new Server.LivePages(github, 600, 600);
            for (int i = 0; i < 50; i++) pages.get("/work");
            Thread.sleep(50);
            equal(1, github.asked.get());
            github.hold.countDown();
        });

        test("if GitHub goes down later, the last good cards stay up", () -> {
            Pretend github = new Pretend();
            var pages = new Server.LivePages(github, 0, 0); // always stale, so every visit refreshes
            pages.get("/work");
            waitFor(pages, "<h3>first</h3>");
            github.down = true;
            int before = github.asked.get();
            while (github.asked.get() < before + 3) {
                contains(pages.get("/work").html(), "<h3>first</h3>");
                Thread.sleep(5);
            }
            github.down = false;
            github.name = "second";
            waitFor(pages, "<h3>second</h3>");
            lacks(pages.get("/work").html(), "<h3>first</h3>");
        });
    }

    private static void waitFor(Server.LivePages pages, String part) throws Exception {
        for (int i = 0; i < 400; i++) {
            if (pages.get("/work").html().contains(part)) return;
            Thread.sleep(5);
        }
        throw new AssertionError("never saw " + part);
    }
}
