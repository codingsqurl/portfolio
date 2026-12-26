package portfolio;

import java.util.regex.Pattern;

/**
 * Makes the site's own files smaller before they're sent.
 *
 * The files in the repo are full of comments that explain them. Visitors' browsers don't
 * need those, and on a phone they cost real time, so the server and the GitHub Pages copy
 * send versions without them. The files in the repo are never changed.
 *
 * It's careful rather than clever: it takes out comments and spare spaces, and never
 * renames or rewrites code. That gets most of the saving with much less that can go wrong.
 */
final class Minify {
    private Minify() {}

    // A comment, and the rest of its line if there's nothing else on it.
    private static final Pattern HTML_COMMENT_LINES = Pattern.compile("(?s)\n[ \t]*<!--.*?-->[ \t]*(?=\n)");
    private static final Pattern HTML_COMMENT = Pattern.compile("(?s)<!--.*?-->");
    private static final Pattern BLANK_LINES = Pattern.compile("\n(?:[ \t]*\n)+");

    /**
     * A page without its comments or blank lines. Do this last: the project cards and the
     * graph find their place in the page by its comments.
     */
    static String html(String page) {
        page = HTML_COMMENT_LINES.matcher(page).replaceAll("");
        page = HTML_COMMENT.matcher(page).replaceAll("");
        return BLANK_LINES.matcher(page).replaceAll("\n");
    }

    /** A stylesheet without comments, line breaks or spaces it doesn't need. */
    static String css(String css) {
        StringBuilder out = new StringBuilder(css.length());
        int i = 0;
        while (i < css.length()) {
            char c = css.charAt(i);
            if (c == '"' || c == '\'') {
                int end = endOfString(css, i);
                out.append(css, i, end); // text in quotes is kept exactly as it is
                i = end;
            } else if (css.startsWith("/*", i)) {
                i = after(css, "*/", i + 2);
            } else if (Character.isWhitespace(c)) {
                // One space is enough, and there's no need for one after these.
                if (!lastIsOneOf(out, " {};,:(")) out.append(' ');
                i++;
            } else {
                if ("{};,)".indexOf(c) >= 0 && lastIsOneOf(out, " ")) out.setLength(out.length() - 1);
                if (c == '}' && lastIsOneOf(out, ";")) out.setLength(out.length() - 1);
                out.append(c);
                i++;
            }
        }
        return out.toString().strip();
    }

    /**
     * A script without its comments, indentation or blank lines. Every other line break
     * stays, because JavaScript sometimes ends a statement at one.
     */
    static String js(String js) {
        StringBuilder out = new StringBuilder(js.length());
        int i = 0;
        while (i < js.length()) {
            char c = js.charAt(i);
            if (c == '`') {
                // These can hold code with more of them inside, which this doesn't follow.
                // None of the site's scripts use one, so stop rather than risk a broken script.
                throw new IllegalArgumentException("Minify.js can't read `template` text; use quotes and + instead");
            }
            if (c == '"' || c == '\'') {
                int end = endOfString(js, i);
                out.append(js, i, end);
                i = end;
            } else if (js.startsWith("//", i)) {
                int end = js.indexOf('\n', i);
                i = end < 0 ? js.length() : end;
            } else if (js.startsWith("/*", i)) {
                int end = after(js, "*/", i + 2);
                // Leave behind what the comment was standing in for: a new line or a space.
                space(out, js.substring(i, end).contains("\n") ? '\n' : ' ');
                i = end;
            } else if (c == '/' && startsRegex(out)) {
                int end = endOfRegex(js, i);
                out.append(js, i, end);
                i = end;
            } else if (Character.isWhitespace(c)) {
                space(out, c == '\n' ? '\n' : ' ');
                i++;
            } else {
                out.append(c);
                i++;
            }
        }
        return out.toString().strip() + "\n";
    }

    /** Adds a space or a new line, unless there's already one. A new line beats a space. */
    private static void space(StringBuilder out, char space) {
        if (space == '\n') {
            if (lastIsOneOf(out, " ")) out.setLength(out.length() - 1);
            if (!lastIsOneOf(out, "\n")) out.append('\n');
        } else if (!lastIsOneOf(out, " \n")) {
            out.append(' ');
        }
    }

    /**
     * Whether a / here starts a pattern (/abc/) rather than dividing. It divides when it
     * comes after a value: a name, a number, or a closing bracket.
     */
    private static boolean startsRegex(StringBuilder before) {
        int end = before.length();
        while (end > 0 && Character.isWhitespace(before.charAt(end - 1))) end--;
        if (end == 0) return true;
        char last = before.charAt(end - 1);
        if (last == ')' || last == ']' || last == '"' || last == '\'') return false;
        if (end > 1 && (last == '+' || last == '-') && before.charAt(end - 2) == last) return false; // i++ / 2
        if (!Character.isJavaIdentifierPart(last)) return true;
        int start = end;
        while (start > 0 && Character.isJavaIdentifierPart(before.charAt(start - 1))) start--;
        // "return /abc/" is a pattern, even though "return" looks like a name.
        return switch (before.substring(start, end)) {
            case "return", "typeof", "case", "in", "of", "delete", "void", "throw", "new", "else", "do" -> true;
            default -> false;
        };
    }

    private static int endOfRegex(String js, int start) {
        boolean inSet = false; // inside [ ], a / is just a character
        for (int i = start + 1; i < js.length() && js.charAt(i) != '\n'; i++) {
            char c = js.charAt(i);
            if (c == '\\') i++;
            else if (c == '[') inSet = true;
            else if (c == ']') inSet = false;
            else if (c == '/' && !inSet) return i + 1;
        }
        throw new IllegalArgumentException("a pattern never ends: " + excerpt(js, start));
    }

    private static int endOfString(String text, int start) {
        for (int i = start + 1; i < text.length(); i++) {
            char c = text.charAt(i);
            if (c == '\\') i++;
            else if (c == text.charAt(start)) return i + 1;
        }
        throw new IllegalArgumentException("a quote never closes: " + excerpt(text, start));
    }

    private static int after(String text, String end, int from) {
        int at = text.indexOf(end, from);
        if (at < 0) throw new IllegalArgumentException("a comment never ends: " + excerpt(text, from));
        return at + end.length();
    }

    private static boolean lastIsOneOf(StringBuilder text, String characters) {
        return text.length() > 0 && characters.indexOf(text.charAt(text.length() - 1)) >= 0;
    }

    private static String excerpt(String text, int at) {
        return text.substring(at, Math.min(text.length(), at + 40));
    }
}
