import os, sys, zipfile

root = "dist"
out = sys.argv[1] if len(sys.argv) > 1 else "mozhi-taptap-h5.zip"
prefix = sys.argv[2].strip("/") if len(sys.argv) > 2 else ""

files = []
for dirpath, _dirnames, filenames in os.walk(root):
    for name in filenames:
        full = os.path.join(dirpath, name)
        rel = os.path.relpath(full, root).replace("\\", "/")
        files.append((full, (prefix + "/" + rel) if prefix else rel))

files.sort(key=lambda x: x[1])
with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
    for full, arc in files:
        z.write(full, arc)

print(out, os.path.getsize(out), "bytes")
with zipfile.ZipFile(out) as z:
    for i in z.infolist():
        print(f"{i.file_size:>8}  {i.filename}")
