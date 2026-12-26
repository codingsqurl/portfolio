package portfolio;

import static portfolio.Check.contains;
import static portfolio.Check.equal;
import static portfolio.Check.isTrue;
import static portfolio.Check.lacks;
import static portfolio.Check.section;
import static portfolio.Check.test;

import java.nio.file.Files;
import java.nio.file.Path;

/** Making files smaller: the comments go, and nothing that matters goes with them. */
final class MinifyTest {
    private MinifyTest() {}

    static void run() {
        section("Minify");

        test("a page loses its comments and blank lines, and keeps its indentation", () -> {
            equal("<ul>\n  <li>a</li>\n</ul>", Minify.html("<ul>\n  <!-- one\n  two -->\n\n  <li>a<!-- b --></li>\n</ul>"));
        });

        test("a stylesheet loses comments and spare spaces, but not the ones that mean something", () -> {
            equal(".a .b:hover>i{color:red;margin:0 1px}", Minify.css("/* x */\n.a .b:hover>i {\n  color: red;\n  margin: 0 1px;\n}\n"));
            equal("a{width:calc(1px + 2px)}", Minify.css("a { width: calc( 1px + 2px ); }"));
            equal("@media (a) and (b){a{top:0}}", Minify.css("@media (a) and (b) {\n  a { top: 0; }\n}"));
            equal("a{content:\"/* kept */  ;\"}", Minify.css("a { content: \"/* kept */  ;\"; }"));
        });

        test("a script loses comments and indentation, and keeps its line breaks", () -> {
            equal("a()\nb()\n", Minify.js("// one\na() // two\n\n  /* three\n */  b()\n"));
            equal("return a\n", Minify.js("return/* x */a"));
        });

        test("a // or /* inside quotes or a pattern isn't mistaken for a comment", () -> {
            for (String line : new String[] {"var u = 'https://x.example';", "var r = /[/*]\\/\\//g;", "return /\\/*'/.test(s);",
                    "var q = \"a \\\" // b\";"}) {
                equal(line + "\n", Minify.js(line));
            }
        });

        test("dividing isn't mistaken for a pattern", () -> {
            equal("x = a / b; y = (c) / 2; z = i++ / 2;\n", Minify.js("x = a / b; y = (c) / 2; z = i++ / 2; // half"));
        });

        test("anything it can't read safely stops it, instead of sending a broken script", () -> {
            for (String bad : new String[] {"var a = `x`;", "var a = 'x", "/* never ends"}) {
                boolean stopped = false;
                try {
                    Minify.js(bad);
                } catch (IllegalArgumentException expected) {
                    stopped = true;
                }
                isTrue(stopped, "stopped at " + bad);
            }
        });

        test("the site's own styles and scripts are sent without comments, and much smaller", () -> {
            for (String name : new String[] {"style.css", "motion.js", "ascii.js", "brain.js", "consent.js"}) {
                String sent = Client.get("/" + name).text();
                isTrue(sent.length() < Files.size(Path.of(name)) * 0.85, name + " is smaller");
                lacks(sent, "\n  ");
            }
            // Someone else's file is sent exactly as it came.
            equal(Files.readString(Path.of("gsap.min.js")), Client.get("/gsap.min.js").text());
            contains(Client.get("/motion.js").text(), "prefers-reduced-motion");
        });
    }
}
