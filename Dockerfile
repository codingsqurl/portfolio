# The recipe Fly.io follows to package the site and its server into a container.
# It has two steps: compile the Java code with the full JDK, then copy just the
# result into a much smaller image that can only run Java, not build it.

# Both images are pinned: the tag says which Java this is, and the sha256 is a fingerprint of the
# exact image, so a deploy can never quietly get a different one. Dependabot opens a pull
# request when there's a newer one (.github/dependabot.yml). Update the two together.

# ---------- Step 1: compile ----------
FROM eclipse-temurin:21.0.13.1_2-jdk-alpine@sha256:c07bb82e004a166b5d3d63b84ad70e2e822f228505e2e0c0b8dfdc2890d22f13 AS build
WORKDIR /build
COPY server/src/ src/
RUN javac -d classes --release 21 $(find src -name '*.java')

# ---------- Step 2: the image that actually runs ----------
# The JRE ("Java runtime") has no compiler, so there are fewer programs inside to exploit.
FROM eclipse-temurin:21.0.13.1_2-jre-alpine@sha256:5d7689f47d670aca766b9503a70bccc2d73b4eb9221ae8f714ae958313c4ce70

WORKDIR /srv

# Only the compiled server and the public site files go in. Notes like README.md
# and the checklists never reach the live server, and neither does the source code.
COPY --from=build /build/classes/ classes/
COPY index.html work.html activity.html resume.html contact.html terminal.html 404.html 500.html ./
COPY style.css theme.js consent.js motion.js tabs.js ascii.js brain.js network.js gsap.min.js ./
COPY favicon.svg favicon.ico apple-touch-icon.png icon-192.png icon-512.png site.webmanifest ./
COPY case-woodchuckers.webp case-eande.webp case-portfolio.webp qp-day.webp qp-night.webp qp-gunsmith.webp resume.pdf ./
COPY og-image.png squirrel.png plex-mono.woff2 robots.txt sitemap.xml ./

# Run as a regular user rather than root, so a bug in the server can't take over the container.
RUN adduser -S -H web
USER web

# Most hosts tell the server which port to use through $PORT. If none is given, use 8080.
ENV PORT=8080
EXPOSE 8080
# "exec" lets the host stop the server cleanly.
# The memory settings keep Java well inside Fly's smallest (256 MB) machine:
# a 96 MB cap for the site's data, the simplest garbage collector, and small thread stacks.
CMD exec java -Xmx96m -Xss512k -XX:+UseSerialGC -XX:MaxMetaspaceSize=48m -XX:+ExitOnOutOfMemoryError \
    -cp classes portfolio.Server
