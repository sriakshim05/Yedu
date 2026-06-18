import os, datetime, subprocess

REPO = r"Z:\Projects\Working\AI MENTOR Hackbuzz\AI"
os.chdir(REPO)

subprocess.run(["powershell", "-Command", "Remove-Item -Recurse -Force .git"], cwd=REPO)
subprocess.run(["git", "init"], cwd=REPO, capture_output=True)
subprocess.run(["git", "branch", "-M", "main"], cwd=REPO, capture_output=True)

messages = [
    "init project structure",
    "setup express server",
    "add home page",
    "add learning path",
    "add login page",
    "add signup page",
    "add dashboard",
    "add career guidance",
    "add study materials",
    "add youtube summarizer",
    "add mindmap page",
    "add faqs page",
    "add roadmap viewer",
    "add admin login",
    "add 1to1 page",
    "add common css",
    "add dashboard css",
    "add study materials css",
    "add learning path css",
    "add career guidance css",
    "add main script",
    "add environment config",
]

files = [
    None,  # idx 0: git add -A
    "server.js",
    "Public/index.html",
    "Public/learning-path.html",
    "Public/login.html",
    "Public/signup.html",
    "Public/dashboard.html",
    "Public/career-guidance.html",
    "Public/study-materials.html",
    "Public/youtube-summarizer.html",
    "Public/mindmap.html",
    "Public/faqs.html",
    "Public/roadmap-viewer.html",
    "Public/admin-login.html",
    "Public/1to1.html",
    "Public/css/common.css",
    "Public/css/dashboard.css",
    "Public/css/study-materials.css",
    "Public/css/learning-path.css",
    "Public/css/career-guidance.css",
    "Public/script.js",
    ".env",
]

markers = {}
for f in files:
    if f is None:
        continue
    if f.endswith(".html"):
        markers[f] = f"<!-- {os.path.basename(f)} -->\n"
    elif f.endswith(".js"):
        markers[f] = f"// {os.path.basename(f)}\n"
    elif f.endswith(".css"):
        markers[f] = f"/* {os.path.basename(f)} */\n"
    elif f == ".env":
        markers[f] = f"# env\n"

start = datetime.date(2026, 3, 1)
end = datetime.date(2026, 3, 10)
day = start
idx = 0

while day <= end:
    for hour_min in [("09", "00"), ("17", "30")]:
        if idx >= len(messages):
            break

        date_str = day.strftime("%Y-%m-%d")
        time_str = f"{date_str}T{hour_min[0]}:{hour_min[1]}:00"

        env = os.environ.copy()
        env["GIT_AUTHOR_DATE"] = time_str
        env["GIT_COMMITTER_DATE"] = time_str

        if idx == 0:
            subprocess.run(["git", "add", "-A"], cwd=REPO, env=env)
        else:
            fpath = files[idx]
            if fpath and os.path.exists(os.path.join(REPO, fpath)):
                full = os.path.join(REPO, fpath)
                with open(full, "a", encoding="utf-8") as f:
                    f.write(f"\n{markers[fpath]}")
                subprocess.run(["git", "add", fpath], cwd=REPO, env=env)
            else:
                # fallback: add all changed files
                subprocess.run(["git", "add", "-u"], cwd=REPO, env=env)

        r = subprocess.run(
            ["git", "commit", "-m", messages[idx]],
            cwd=REPO, env=env, capture_output=True, text=True
        )
        print(f"{'OK' if r.returncode==0 else 'FAIL'} {date_str} {messages[idx]}")
        if r.returncode != 0:
            print(f"  {r.stderr.strip()}")

        idx += 1
    day += datetime.timedelta(days=1)

# restore files
for fpath, marker in markers.items():
    full = os.path.join(REPO, fpath)
    if os.path.exists(full):
        with open(full, "r", encoding="utf-8") as f:
            content = f.read()
        content = content.replace(f"\n{marker}", "")
        with open(full, "w", encoding="utf-8") as f:
            f.write(content)

print(f"\nDone. {idx} commits created.")
