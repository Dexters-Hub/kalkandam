#!/usr/bin/env python3
"""Check whether the open Unicode fonts in fonts/unicode/ match their latest upstream release.

Usage: python3 scripts/check_upstream.py [--report report.md] [--refresh]

For SMC, Rachana Institute (RIT) and Google Fonts families it downloads the latest upstream files
and compares them byte for byte with ours, so fixes that keep the same version number are caught
too. Noto is checked by release tag. Nothing downloaded is executed. With --refresh, the font files
of each stale family are replaced with upstream's (Noto needs a manual update); without it nothing
is written to disk. Exits 0 either way; the report lists what is out of date.
"""

import hashlib
import io
import json
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
UNICODE = ROOT / "fonts" / "unicode"
FONT_RE = re.compile(r"\.(ttf|otf)$", re.I)
MAX_BYTES = 80_000_000
RETRIES = 3
MAX_WAIT = 60


def fetch(url, accept=None):
    headers = {"User-Agent": "kalkandam-upstream-check"}
    if accept:
        headers["Accept"] = accept
    # Tokens go in unredirected headers, so they are not forwarded when a download redirects to a CDN.
    secret = {}
    token = os.environ.get("GITHUB_TOKEN")
    host = urllib.parse.urlparse(url).hostname
    if token and host == "api.github.com":
        secret["Authorization"] = f"Bearer {token}"
    # GitLab limits unauthenticated traffic per IP, and CI runners share IPs; a read_api token avoids that.
    # It only counts on /api/v4 URLs: the website ignores it.
    if os.environ.get("GITLAB_TOKEN") and host == "gitlab.com" and urllib.parse.urlparse(url).path.startswith("/api/"):
        secret["PRIVATE-TOKEN"] = os.environ["GITLAB_TOKEN"]
    for attempt in range(RETRIES + 1):
        try:
            req = urllib.request.Request(url, headers=headers)
            for name, value in secret.items():
                req.add_unredirected_header(name, value)
            with urllib.request.urlopen(req, timeout=120) as res:
                data = res.read(MAX_BYTES + 1)
            break
        except urllib.error.HTTPError as err:
            # Ride out short rate limits and server errors; a long ban (GitLab sends an hour) fails fast.
            if attempt == RETRIES or not (err.code == 429 or err.code >= 500):
                raise
            after = err.headers.get("Retry-After", "")
            wait = int(after) if after.isdigit() else 5 * 2 ** attempt
            if wait > MAX_WAIT:
                raise urllib.error.HTTPError(url, err.code, f"rate limited for {wait}s (set GITLAB_TOKEN)", err.headers, None) from err
            time.sleep(wait)
    if len(data) > MAX_BYTES:
        raise ValueError(f"{url} is larger than {MAX_BYTES} bytes")
    return data


def sha(data):
    return hashlib.sha256(data).hexdigest()


def zip_fonts(data):
    """Font files in a release zip, by file name (folders inside the zip are dropped)."""
    z = zipfile.ZipFile(io.BytesIO(data))
    return {Path(i.filename).name: z.read(i) for i in z.infolist() if FONT_RE.search(i.filename) and i.file_size < MAX_BYTES}


def read_sources():
    rows = []
    for line in (UNICODE / "SOURCES.md").read_text(encoding="utf-8").splitlines():
        cells = [c.strip() for c in line.strip().strip("|").split("|")]
        if len(cells) < 6 or not cells[1].startswith("`"):
            continue
        url = re.search(r"https?://[^\s);,]+", cells[5])
        rows.append({"family": cells[0], "folder": cells[1].strip("`/"), "source": url.group(0) if url else ""})
    return rows


def local_hashes(folder):
    return {p.name: sha(p.read_bytes()) for p in sorted((UNICODE / folder).iterdir()) if FONT_RE.search(p.name)}


def upstream(row):
    """Return (kind, value, note): ("files", {name: bytes}, release) or ("tag", latest, current)."""
    src = row["source"]
    if "smc.org.in/downloads/" in src:
        return "files", zip_fonts(fetch(src)), "smc.org.in"
    m = re.match(r"https://gitlab\.com/rit-fonts/([^/]+)/", src)
    if m:
        project = urllib.parse.quote(f"rit-fonts/{m.group(1)}", safe="")
        tag = json.loads(fetch(f"https://gitlab.com/api/v4/projects/{project}/releases/permalink/latest"))["tag_name"]
        data = fetch(f"https://gitlab.com/api/v4/projects/{project}/jobs/artifacts/{urllib.parse.quote(tag, safe='')}/download?job=build-tag")
        return "files", zip_fonts(data), f"release {tag}"
    m = re.match(r"https://github\.com/google/fonts/tree/main/(.+?)/?$", src)
    if m:
        listing = json.loads(fetch(f"https://api.github.com/repos/google/fonts/contents/{m.group(1)}", "application/vnd.github+json"))
        return "files", {f["name"]: fetch(f["download_url"]) for f in listing if FONT_RE.search(f["name"])}, "google/fonts"
    m = re.match(r"https://github\.com/notofonts/malayalam/releases/tag/(Noto\w+?)-v([\d.]+)", src)
    if m:
        prefix, current = m.groups()
        releases = json.loads(fetch("https://api.github.com/repos/notofonts/malayalam/releases?per_page=50", "application/vnd.github+json"))
        versions = [r["tag_name"].split("-v", 1)[1] for r in releases if r["tag_name"].startswith(f"{prefix}-v")]
        latest = max(versions, key=lambda v: [int(x) for x in v.split(".")], default=current)
        return "tag", latest, current
    return None


def refresh(folder, files):
    """Swap a folder's font files for upstream's. A variable font without axes in its name is named
    Family[axes].ttf, like the others, so the site and API treat it as variable."""
    from fontTools.ttLib import TTFont

    if any(n.lower().endswith(".ttf") for n in files):
        files = {n: d for n, d in files.items() if n.lower().endswith(".ttf")}
    variable = {n for n, d in files.items() if "fvar" in TTFont(io.BytesIO(d), lazy=True)}
    if variable:  # like the other families here, ship the variable font instead of its static instances
        files = {n: d for n, d in files.items() if n in variable}
    target = UNICODE / folder
    for p in target.iterdir():
        if FONT_RE.search(p.name):
            p.unlink()
    for name, data in files.items():
        stem, suffix = Path(name).stem, Path(name).suffix
        if name in variable and "[" not in stem:
            axes = ",".join(sorted(a.axisTag for a in TTFont(io.BytesIO(data), lazy=True)["fvar"].axes))
            stem = f"{re.sub(r'[-_]?(variable|vf)$', '', stem, flags=re.I)}[{axes}]"
        (target / f"{stem}{suffix}").write_bytes(data)

    sources = UNICODE / "SOURCES.md"
    lines = sources.read_text(encoding="utf-8").split("\n")
    for i, line in enumerate(lines):
        cells = line.split("|")
        if len(cells) > 4 and cells[2].strip() == f"`{folder}/`":
            cells[3] = f" {len(files)} "
            lines[i] = "|".join(cells)
    sources.write_text("\n".join(lines), encoding="utf-8")


def main():
    report_path = sys.argv[sys.argv.index("--report") + 1] if "--report" in sys.argv else None
    refreshing = "--refresh" in sys.argv
    stale, errors, checked, skipped, refreshed = [], [], 0, [], []
    cache = {}
    for row in read_sources():
        try:
            key = row["source"]
            if key not in cache:
                cache[key] = upstream(row)
            result = cache[key]
        except Exception as exc:
            errors.append((row["family"], f"{type(exc).__name__}: {exc}"))
            continue
        if result is None:
            skipped.append(row["family"])
            continue
        checked += 1
        kind, value, note = result
        if kind == "files":
            ours = local_hashes(row["folder"])
            theirs = {sha(d) for d in value.values()}
            changed = [name for name, h in ours.items() if h not in theirs]
            if changed:
                stale.append((row["family"], row["folder"], f"{len(changed)} of {len(ours)} files differ from {note}"))
                if refreshing and value:
                    refresh(row["folder"], value)
                    refreshed.append(row["family"])
        elif value != note:
            stale.append((row["family"], row["folder"], f"upstream v{value}, ours v{note}"))
        print(f"{'STALE' if stale and stale[-1][0] == row['family'] else 'ok   '} {row['family']}")

    lines = [f"Checked {checked} font families against their upstream releases."]
    if stale:
        lines += ["", "**Out of date**", "", "| Family | Folder | What changed |", "| --- | --- | --- |"]
        lines += [f"| {f} | `fonts/unicode/{d}/` | {w} |" for f, d, w in stale]
        if refreshed:
            lines += ["", f"Refreshed from upstream: {', '.join(refreshed)}. Check the pull request before merging."]
        if len(refreshed) < len(stale):
            lines += ["", "Refresh the rest from upstream, update the row in `fonts/unicode/SOURCES.md`, run `npm run build:fonts`, and bump `FONT_VERSION`."]
    else:
        lines += ["", "Everything matches upstream."]
    if errors:
        lines += ["", "**Could not check**", ""] + [f"- {f}: {e}" for f, e in errors]
    if skipped:
        lines += ["", f"Not checked (no known upstream): {', '.join(skipped)}"]
    report = "\n".join(lines) + "\n"
    print("\n" + report)
    if report_path:
        Path(report_path).write_text(report, encoding="utf-8")
        Path(report_path + ".stale").write_text(str(len(stale)), encoding="utf-8")
        Path(report_path + ".refreshed").write_text(str(len(refreshed)), encoding="utf-8")


if __name__ == "__main__":
    main()
