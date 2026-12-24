"""Create downloadable archives and include the paper and notices in each."""
import argparse
import hashlib
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED

root=Path(__file__).resolve().parents[1]
dest=root/"dist"
args=argparse.ArgumentParser()
args.add_argument("target",choices=["all","macos","linux","windows"],default="all",nargs="?")
target=args.parse_args().target

def files_for_system(system):
    if system=="macos":
        app=dest/"CueScope.app"
        assert (app/"Contents"/"MacOS"/"CueScope").is_file()
        for f in sorted(app.rglob("*")):
            if f.is_file():
                yield f,f.relative_to(dest)
    else:
        filename="CueScope-Windows-x64.exe" if system=="windows" else "CueScope-linux-amd64"
        yield dest/filename,filename
    yield root/"docs"/"CueScope.pdf","CueScope.pdf"
    yield root/"DESKTOP.md","Guide.md"
    for notice in sorted((root/"worker"/"fonts").glob("*_OFL.txt"))+sorted((root/"packaging").glob("Go-*.txt")):
        yield notice,"Notices/"+notice.name

checks=[]
for system,name in (("macos","CueScope-Mac"),("windows","CueScope-Windows"),("linux","CueScope-Linux")):
    if target not in ("all",system):
        continue
    path=dest/(name+".zip")
    with ZipFile(path,"w",ZIP_DEFLATED,compresslevel=9) as archive:
        for src,out in files_for_system(system):
            archive.write(src,out)
    with ZipFile(path) as archive:
        assert archive.testzip() is None
    checks.append(hashlib.sha256(path.read_bytes()).hexdigest()+"  "+path.name+"\n")
    print(path)
(dest/"RELEASE-SHA256SUMS").write_text("".join(checks))

