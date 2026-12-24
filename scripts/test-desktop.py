"""Optional local smoke test. Requires Playwright for Python and Chromium."""
import argparse
import csv
import io
import math
import time
from pathlib import Path
import shutil
import subprocess
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright, expect

parser = argparse.ArgumentParser()
parser.add_argument("binary", type=Path)
parser.add_argument("--video", type=Path, help="Optional local match recording")
parser.add_argument("--image", type=Path, help="Optional still image")
parser.add_argument("--screenshot", type=Path, help="Save the reconstructed replay dashboard")
parser.add_argument("--chromium", default=shutil.which("chromium"))
args = parser.parse_args()

def download(page, selector):
    with page.expect_download(timeout=15000) as d:
        page.locator(selector).click()
    return d.value.path().read_bytes()

def wait_for_video(page,seconds):
    deadline=time.monotonic()+20
    while time.monotonic()<deadline:
        if page.locator("#video").evaluate("v=>v.currentTime")>seconds:
            return
        page.wait_for_timeout(100)
    raise AssertionError("Check the recording format or the browser video decoder.")

def check(page):
    expect(page.locator("#counter")).to_have_text("11 / 31", timeout=20000)
    expect(page.locator("#qualityTitle")).to_have_text("Attack quality")
    expect(page.locator("#defPct")).to_have_text("35.0")
    expect(page.locator("#scoreBig")).to_have_text("34 : 0")
    expect(page.locator("#lp")).to_have_text("74.0%")
    expect(page.locator("#rp")).to_have_text("26.0%")
    page.evaluate("document.fonts.ready")
    if args.screenshot:
        page.screenshot(path=str(args.screenshot))
    for w,h in [(1440,900),(1366,768),(1280,800)]:
        page.set_viewport_size({"width":w,"height":h})
        print(w,h,"document size",page.evaluate("[document.documentElement.scrollWidth,document.documentElement.scrollHeight]"))
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth+1")
    page.set_viewport_size({"width":1440,"height":900})
    page.locator("#proposed").click()
    expect(page.locator("#qualityTitle")).to_have_text("Safety preview")
    expect(page.locator("#defPct")).to_have_text("91.9%")
    page.select_option("#paths", "defence")
    page.locator("#rotate").click()
    page.locator("#rotate").click()
    page.locator("#next").click()
    expect(page.locator("#counter")).to_have_text("12 / 31")
    expect(page.locator("#qualityTitle")).to_have_text("Safety quality")
    expect(page.locator("#defPct")).to_have_text("98.1%")
    page.locator("#back").click()
    expect(page.locator("#counter")).to_have_text("11 / 31")
    page.locator("#audit").click()
    expect(page.locator("#report tbody tr")).to_have_count(31)
    page.locator("#close").click()
    page.locator("#coords").click()
    expect(page.locator("#csv")).to_be_visible()
    coords=download(page,"#csv").decode("utf-8-sig").strip().splitlines()
    assert len(coords)==17, len(coords)
    if page.locator("#dialog").is_visible():
        page.locator("#close").click()
    png=download(page,"#download")
    assert png[:8]==b"\x89PNG\r\n\x1a\n"
    output=download(page,"#export").decode("utf-8-sig")
    ref=Path(__file__).resolve().parents[1]/"docs"/"positions.csv"
    targets=list(csv.DictReader(io.StringIO(ref.read_text(encoding="utf-8"))))
    got=list(csv.DictReader(io.StringIO(output)))
    assert len(got)==len(targets)==31
    for j,(a,b) in enumerate(zip(got,targets),1):
        for key in ("p_left","p_right","safety_success","quality_fraction","p_score","p_20","over_this_visit"):
            src={"p_score":"score","p_20":"p20","over_this_visit":"go_clear","quality_fraction":"quality_0_1"}.get(key,key)
            if a[key]==b[src]=="":continue
            assert math.isclose(float(a[key]),float(b[src]),abs_tol=1e-9),(j,key)
    print("31 exported forecasts matched the paper. Position export and table image passed.")
    page.locator("#replay").click()
    expect(page.locator("#counter")).to_have_text("1 / 31")
    page.locator("#run").click()
    expect(page.locator("#counter")).to_have_text("2 / 31",timeout=8000)
    page.locator("#run").click()
    page.locator("#settings").click()
    expect(page.locator("#watch")).to_have_attribute("aria-pressed","false")
    page.locator("#close").click()
    if args.image:
        page.locator("#file").set_input_files(args.image.resolve())
        expect(page.locator("#source")).to_have_text("Image")
        expect(page.locator("#state")).not_to_have_text("Loading footage")
        print("Image",page.locator("#state").text_content(),page.locator("#scoreBig").text_content())
    if args.video:
        page.locator("#file").set_input_files(args.video.resolve())
        expect(page.locator("#source")).to_have_text("Local video")
        wait_for_video(page,1)
        page.locator("#pause").click()
        expect(page.locator("#state")).to_have_text("Frame frozen")
        page.locator("#pause").click()
        wait_for_video(page,3)
        print("Video",page.locator("#state").text_content(),page.locator("#scoreBig").text_content())
        page.locator("#stop").click()
        page.locator("#replay").click()
        expect(page.locator("#counter")).to_have_text("1 / 31")

def run():
    with sync_playwright() as pw:
        browser=pw.chromium.launch(headless=True, executable_path=args.chromium)
        proc=subprocess.Popen([str(args.binary.resolve()),"-headless"],stdout=subprocess.PIPE,text=True)
        try:
            url=proc.stdout.readline().strip()
            assert urlsplit(url).hostname=="127.0.0.1"
            page=browser.new_page(viewport={"width":1440,"height":900},reduced_motion="reduce")
            errors=[]
            page.on("pageerror",lambda e:errors.append(str(e)))
            def local(route):
                u=urlsplit(route.request.url)
                if u.scheme in ("http","https") and u.netloc!=urlsplit(url).netloc:
                    errors.append("Unexpected outbound request to "+str(u.hostname))
                    return route.abort()
                if u.path in ("/analyze","/review","/score"):
                    errors.append("Unexpected external analysis attempt")
                    return route.abort()
                return route.continue_()
            page.route("**/*",local)
            page.goto(url)
            check(page)
            assert not errors,errors
            print("Desktop checks passed.")
        finally:
            browser.close()
            if proc.poll() is None:
                proc.terminate()
                proc.wait(timeout=10)
if __name__=="__main__":
    run()
