package portfolio;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;

/**
 * Refreshes the backup copies of the project cards and contribution graph saved
 * in the HTML files. The live server keeps its own copies fresh; these are what it
 * shows if GitHub can't be reached. Run it from the repo folder with:
 *
 *     ./run.sh refresh
 */
public final class Refresh {
    private Refresh() {}

    public static void main(String[] args) throws Exception {
        var repos = Projects.fetchRepos();
        var calendar = Contributions.fetchCalendar();
        for (String file : Server.PAGES.values()) {
            Path path = Server.SITE.resolve(file);
            String page = Files.readString(path, StandardCharsets.UTF_8);
            String fresh = Contributions.insertGraph(Server.withCards(file, page, repos), calendar);
            if (!fresh.equals(page)) Files.writeString(path, fresh, StandardCharsets.UTF_8);
        }

        System.out.println("wrote " + repos.size() + " project cards: "
                + String.join(", ", repos.stream().map(r -> String.valueOf(r.get("name"))).toList()));
        System.out.println("wrote the contribution graph: " + calendar.count() + " contributions over "
                + calendar.days().size() + " days");
    }
}
