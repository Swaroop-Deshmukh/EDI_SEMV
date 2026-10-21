import os
import re

frontend_src = os.path.join("frontend", "src")
matches = []

for root, dirs, files in os.walk(frontend_src):
    if "mock" in root.split(os.sep):
        continue
    for file in files:
        if file.endswith((".ts", ".tsx")):
            path = os.path.join(root, file)
            rel_path = os.path.relpath(path, frontend_src)
            with open(path, "r", encoding="utf-8") as f:
                for idx, line in enumerate(f):
                    if re.search(r"from\s+['\"][^'\"]*mock", line) or re.search(r"import\s+.*['\"][^'\"]*mock", line):
                        matches.append((rel_path, idx + 1, line.strip()))

print(f"Total files with mock imports: {len(set(m[0] for m in matches))}")
print(f"Total import statements: {len(matches)}")
for rel, line_no, content in matches:
    print(f"{rel}:{line_no}: {content}")
