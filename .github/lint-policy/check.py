"""Read untrusted PR blobs as data. Never load the proposed ESLint config."""
import json
import re
import subprocess
import sys

BASELINE = "eslint-suppressions.json"
PROTECTED = re.compile(
    r"(^|/)(eslint\.config\.[^/]+|\.eslintignore|\.eslintrc[^/]*|eslint/.*|"
    r"tsconfig[^/]*\.json|\.github/lint-policy/.*|\.github/CODEOWNERS)$"
    r"|^(\.github|\.depot)/(workflows|actions)/"
    r"|^(packages/eslint-config-agents/|scripts/(lint-policy/|distribute-agent-lint))"
)


def counts(data):
    result = {}
    for path, rules in json.loads(data).items():
        for rule, entry in rules.items():
            count = entry["count"]
            if type(count) is not int or count <= 0 or set(entry) != {"count"}:
                raise ValueError("Invalid suppression count")
            result[path, rule] = count
    return result


def enforcement(data):
    pkg = json.loads(data)
    return (
        pkg.get("eslintConfig"),
        pkg.get("scripts", {}),
        {section: {k: v for k, v in pkg.get(section, {}).items()
                   if "eslint" in k or k in ("typescript", "@typescript/native")}
         for section in ("dependencies", "devDependencies", "peerDependencies")},
        pkg.get("overrides"), pkg.get("resolutions"),
    )


def reasons(path, before, after):
    if path == BASELINE:
        old = counts(before)
        return [f"{file}: {rule} ({old.get((file, rule), 0)} -> {n})"
                for (file, rule), n in counts(after).items() if n > old.get((file, rule), 0)]
    if path == "package.json":
        return [path] if enforcement(before) != enforcement(after) else []
    return [path] if PROTECTED.search(path) else []


def git(*args):
    return subprocess.check_output(["git", *args])


def inspect(base, head):
    ancestor = git("merge-base", base, head).decode().strip()
    changes = git("diff", "--no-renames", "--name-status", "-z", ancestor, head).split(b"\0")
    results = []
    for status, raw in zip(changes[::2], changes[1::2]):
        path = raw.decode()
        before = after = b"{}"
        if path in (BASELINE, "package.json"):
            if status != b"A":
                before = git("show", f"{ancestor}:{path}")
            if status != b"D":
                after = git("show", f"{head}:{path}")
        results.extend(reasons(path, before, after))
    return results


if __name__ == "__main__":
    findings = inspect(sys.argv[1], sys.argv[2])
    for finding in findings:
        print("Review:", ascii(finding))
    sys.exit(3 if findings else 0)
