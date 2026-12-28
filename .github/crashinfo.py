# Prints the reason for an Elah crash in the simulator as GitHub annotations (readable without signing in).
import glob, json, os, subprocess
def note(kind, msg):
    msg = msg.replace("%", "%25").replace("\r", "").replace("\n", "%0A")
    print(f"::{kind}::{msg}")
logs = sorted(glob.glob(os.path.expanduser("~/Library/Logs/DiagnosticReports/*Elah*.ips")), key=os.path.getmtime)
if not logs:
    note("notice", "No Elah crash report found")
else:
    raw = open(logs[-1]).read()
    body = json.loads(raw[raw.index("\n") + 1:])
    imgs = body.get("usedImages", [])
    out = ["Crash: " + json.dumps(body.get("exception", {})), "Termination: " + json.dumps(body.get("termination", {}))[:1500]]
    if body.get("asi"): out.append("ASI: " + json.dumps(body["asi"])[:3000])
    for t in body.get("threads", []):
        if t.get("triggered"):
            for f in t.get("frames", [])[:25]:
                name = imgs[f["imageIndex"]].get("name", "?") if f.get("imageIndex", -1) < len(imgs) else "?"
                out.append(f"{name}  {f.get('symbol', '')}  +{f.get('symbolLocation', '')}  {f.get('sourceFile', '')}:{f.get('sourceLine', '')}")
    note("error", "\n".join(out))
