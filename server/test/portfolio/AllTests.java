package portfolio;

/**
 * Runs every test. From the repo folder:
 *
 *     ./run.sh test
 *
 * It exits with an error code if any test fails, so it can gate a deploy.
 */
public final class AllTests {
    private AllTests() {}

    public static void main(String[] args) throws Exception {
        // Must be set before the server code loads: never call GitHub during tests.
        System.setProperty("portfolio.offline", "true");
        System.setProperty("portfolio.quiet", "true");
        // Act as if behind Fly's front door, so tests can send Fly-Client-IP to be many visitors.
        System.setProperty("portfolio.behindFly", "true");

        JsonTest.run();
        HtmlTest.run();
        MinifyTest.run();
        ProjectsTest.run();
        ContributionsTest.run();
        NetworkTest.run();
        ServerTest.run();
        LivePagesTest.run();
        PagesTest.run();
        FirewallTest.run();
        SnapshotTest.run();

        System.out.println();
        System.out.println(Check.passed + " passed, " + Check.failed + " failed");
        System.exit(Check.failed == 0 ? 0 : 1);
    }
}
