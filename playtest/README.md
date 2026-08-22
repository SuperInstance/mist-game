# MIST Playtest Rig

Playwright harness — verified working 2026-08-22 (see daily memory). Requires:
- playwright installed in a dir: `npm install playwright@1.62.1 --prefix /tmp/pwtest`
- system libs without sudo: `apt download libnspr4 libnss3 libasound2t64 && dpkg -x *.deb ~/.local/chrome-libs/`
- run: `cd /tmp/pwtest && LD_LIBRARY_PATH=$HOME/.local/chrome-libs/usr/lib/x86_64-linux-gnu node <script>`

Scripts: playtest.mjs (full suite), mobile-test.mjs (390px), quilt-view-test.mjs (the quilt worker /view), quilt-deep.mjs (body-text dump).
Run the full suite on every fleet-static-host deploy.
