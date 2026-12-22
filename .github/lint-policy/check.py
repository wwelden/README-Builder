"""Read untrusted PR blobs as data. Never load the proposed ESLint config."""
import fnmatch
import json
import re
import subprocess
import sys

BASELINE = "eslint-suppressions.json"
PROTECTED = re.compile(
    r"(^|/)(eslint\.config\.[^/]+|\.eslintignore|\.eslintrc[^/]*|eslint/.*|"
    r"tsconfig[^/]*\.json|\.github/lint-policy/.*|\.github/CODEOWNERS|bunfig\.toml|"
    r"(vitest\.config|vitest\.workspace|jest\.config)\.[^/]+|\.hindsight/guard\.json)$"
    r"|^(\.github|\.depot)/(workflows|actions)/"
    r"|^(packages/eslint-config-agents/|scripts/(lint-policy/|distribute-agent-lint))"
)


# Scripts that run or gate checks, by name or by command. Other scripts (dev, build, start) may change freely.
CHECK_SCRIPT = re.compile(r"lint|test|check|typecheck|tsc|verify|(^|[:_-])ci($|[:_-])|pre-?commit|pre-?push|prepare|"
                          r"^(pre|post)?install$|^(pre|post)?pack$|^dependencies$")
CHECK_COMMAND = re.compile(r"eslint|\btsc\b|bun test|vitest|jest")
# A package-manager or run-s/npm-run-all call, up to the next shell separator; its arguments name scripts.
INVOKES = re.compile(r"\b(npm-run-all|run-s|run-p|bun|npm|pnpm|yarn)\b([^&|;\n]*)")
CI_FILES = re.compile(r"^(\.github|\.depot)/(workflows|actions)/.*\.ya?ml$")
# Files test runners pick up by name (bun, vitest and jest defaults): a.test.ts, a_spec.js.
TEST_FILE = re.compile(r"(^|/)[^/]*[._](test|spec)\.([^/]*\.)?(ts|tsx|mts|cts|js|jsx|mjs|cjs)$")
# vite.config.* configures vitest through its `test` block; other vite changes pass.
VITE_CONFIG = re.compile(r"(^|/)vite\.config\.[^/]+$")


def referenced(text, scripts):
    """Script names passed to a package manager or runner in `text`: `bun run x`, `npm run --workspace a x`,
    `yarn x`, `run-s lint:*`. Any argument that names a script counts, so options can't hide one."""
    found = set()
    for runner, args in INVOKES.findall(text):
        for token in args.split():
            token = token.strip("'\"")
            # Only run-s/run-p/npm-run-all take script globs; `--filter '*'` names packages.
            if "*" in token and runner in ("npm-run-all", "run-s", "run-p"):
                found |= {n for n in scripts if fnmatch.fnmatchcase(n, token)}
            elif token in scripts:
                found.add(token)
    return found


def check_scripts(scripts, ci=""):
    """Scripts named or acting like checks, the ones CI runs, their pre/post hooks and every script they run."""
    names = {n for n, cmd in scripts.items() if CHECK_SCRIPT.search(n) or CHECK_COMMAND.search(str(cmd))}
    names |= referenced(ci, scripts)
    pending = list(names)
    while pending:
        name = pending.pop()
        for ref in referenced(str(scripts.get(name, "")), scripts) | {f"pre{name}", f"post{name}"}:
            if ref in scripts and ref not in names:
                names.add(ref)
                pending.append(ref)
    return names


def counts(data):
    result = {}
    for path, rules in json.loads(data).items():
        for rule, entry in rules.items():
            count = entry["count"]
            if type(count) is not int or count <= 0 or set(entry) != {"count"}:
                raise ValueError("Invalid suppression count")
            result[path, rule] = count
    return result


def manifest_changed(before, after, ci=""):
    old, new = json.loads(before), json.loads(after)
    old_scripts, new_scripts = old.get("scripts", {}), new.get("scripts", {})
    if not isinstance(old_scripts, dict) or not isinstance(new_scripts, dict):
        return True
    names = check_scripts(old_scripts, ci) | check_scripts(new_scripts, ci)
    scripts_changed = any(old_scripts.get(n) != new_scripts.get(n) for n in names)
    return scripts_changed or enforcement(old) != enforcement(new)


def enforcement(pkg):
    return (
        pkg.get("eslintConfig"),
        pkg.get("jest"),
        {section: {k: v for k, v in pkg.get(section, {}).items()
                   if "eslint" in k or k in ("typescript", "@typescript/native")}
         for section in ("dependencies", "devDependencies", "peerDependencies")},
        pkg.get("overrides"), pkg.get("resolutions"),
    )


def reasons(path, before, after, ci=""):
    if path == BASELINE:
        old = counts(before)
        return [f"{file}: {rule} ({old.get((file, rule), 0)} -> {n})"
                for (file, rule), n in counts(after).items() if n > old.get((file, rule), 0)]
    if path == "package.json":
        return [path] if manifest_changed(before, after, ci) else []
    if VITE_CONFIG.search(path):
        return [path] if any(re.search(r"\btest\s*:", text) for text in (before, after)) else []
    return [path] if PROTECTED.search(path) else []


def git(*args):
    return subprocess.check_output(["git", *args])


def inspect(base, head):
    ancestor = git("merge-base", base, head).decode().strip()
    changes = git("diff", "--no-renames", "--name-status", "-z", ancestor, head).split(b"\0")
    # Read workflows and actions from the trusted base only, so a PR can't hide a CI script by editing them.
    ci = "\n".join(git("show", ancestor.encode() + b":" + name).decode(errors="replace")
                   for name in git("ls-tree", "-r", "--name-only", "-z", ancestor).split(b"\0")
                   if CI_FILES.match(name.decode(errors="replace")))
    results = []
    for status, raw in zip(changes[::2], changes[1::2]):
        path = raw.decode()
        before = after = b"{}"
        if path in (BASELINE, "package.json") or VITE_CONFIG.search(path):
            if status != b"A":
                before = git("show", f"{ancestor}:{path}")
            if status != b"D":
                after = git("show", f"{head}:{path}")
        if VITE_CONFIG.search(path):
            before, after = before.decode(errors="replace"), after.decode(errors="replace")
        results.extend(reasons(path, before, after, ci))
    # A move between test paths is not a deletion. Deleting a test, or renaming it to a path that
    # isn't a test file (`a.test.ts.disabled`), is.
    entries = git("diff", "--find-renames", "--diff-filter=DR", "--name-status", "-z", ancestor, head).split(b"\0")
    i = 0
    while i + 1 < len(entries):
        status, old = entries[i].decode(), entries[i + 1].decode()
        new = entries[i + 2].decode() if status.startswith("R") else None
        i += 3 if new is not None else 2
        if TEST_FILE.search(old) and not (new and TEST_FILE.search(new)):
            results.append(f"{old} (test file deleted)")
    return results


if __name__ == "__main__":
    findings = inspect(sys.argv[1], sys.argv[2])
    for finding in findings:
        print("Review:", ascii(finding))
    sys.exit(3 if findings else 0)
