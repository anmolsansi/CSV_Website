"""OL-04 boundary vectors; run directly with Node to check the extension too."""
import json
from pathlib import Path
import subprocess
import sys

import pytest

from app.services.opened_links import is_recognized_detail_url, opened_job_identity

GH = "https://boards.greenhouse.io/example/jobs/17"
LEVER = "https://jobs.lever.co/example/job-17"

# (name, raw URL, browser eligibility, conservative Python eligibility)
VECTORS = [
    ("greenhouse", GH, True, True),
    ("tracking", GH + "?utm_source=x", True, True),
    ("meaningful-query", GH + "?a=1&b=2", True, True),
    ("encoded-host", GH.replace("boards", "%62oards"), True, False),
    ("dot-segment", GH.replace("/example/", "/x/../example/"), True, False),
    ("encoded-dot-segment", GH.replace("/example/", "/x/%2e%2e/example/"), True, False),
    ("repaired-authority", GH.replace("https://", "https:////"), True, False),
    ("empty-userinfo", GH.replace("https://", "https://@"), True, False),
    ("empty-user-password", GH.replace("https://", "https://:@"), True, False),
    ("credentials", GH.replace("https://", "https://user@"), False, False),
    ("default-port", GH.replace(".io/", ".io:443/"), True, True),
    ("padded-default-port", GH.replace(".io/", ".io:0443/"), True, True),
    ("empty-port", GH.replace(".io/", ".io:/"), True, True),
    ("nondefault-port", GH.replace(".io/", ".io:444/"), False, False),
    ("trailing-host-dot", GH.replace(".io/", ".io./"), False, False),
    ("repaired-backslash-path", GH.replace(".io/", ".io\\"), True, False),
    ("query-backslash", GH + "?value=a\\b", True, False),
    ("fragment-backslash", GH + "#a\\b", True, False),
    ("encoded-secret-key", GH + "?%74oken=x", False, False),
    ("uppercase-secret-key", GH + "?TOKEN=", False, False),
    ("bare-secret-key", GH + "?token", False, False),
    ("semicolon-query-value", GH + "?x=1;token=2", True, True),
    ("unicode-query", GH + "?x=é", True, True),
    ("astral-query", GH + "?x=😀", True, True),
    ("invalid-percent-utf8", GH + "?a=%FF", True, True),
    ("trailing-nbsp", GH + "?a=1\u00a0", False, False),
    ("trailing-bom", GH + "?a=1\ufeff", False, False),
    ("leading-bom", "\ufeff" + GH, False, False),
    ("control", GH + "\x7f", False, False),
    ("uppercase-scheme", GH.replace("https", "HTTPS"), True, True),
    ("uppercase-host", GH.replace("boards", "BOARDS"), True, True),
    ("double-path-slash", GH.replace("/jobs/", "/jobs//"), False, False),
    ("encoded-path-letter", GH.replace("/example/", "/%65xample/"), False, False),
    ("trailing-slash", GH + "/", False, False),
    ("lever", LEVER, True, True),
    ("lever-tracking", LEVER + "?utm_campaign=x", True, True),
    ("lever-http", LEVER.replace("https", "http"), False, False),
    ("lever-apply", LEVER + "/apply", False, False),
    ("lever-secret", LEVER + "?auth=synthetic", False, False),
    ("greenhouse-alternate", "https://job-boards.greenhouse.io/example/jobs/17", True, True),
]


@pytest.mark.parametrize("name,url,browser,expected", VECTORS, ids=[v[0] for v in VECTORS])
def test_ol_04_boundary(name, url, browser, expected):
    assert is_recognized_detail_url(url) is expected
    assert not expected or browser, "Python must not broaden browser eligibility"
    identity = opened_job_identity(url)
    assert identity.namespace == ("canonical" if expected else "exact")
    if not expected:
        assert identity.url == url


def verify_browser_classifier(path: Path) -> None:
    """Compare the checked-in browser classifier, not a reimplemented JS copy."""
    script = """
import {readFileSync} from 'node:fs';
const source = readFileSync(process.argv[1], 'utf8');
const {classifyJobDetailUrl} = await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'));
const urls = JSON.parse(readFileSync(0, 'utf8'));
console.log(JSON.stringify(urls.map(url => classifyJobDetailUrl(url).supported)));
"""
    result = subprocess.run(
        ["node", "--input-type=module", "-e", script, str(path)],
        input=json.dumps([v[1] for v in VECTORS]),
        capture_output=True, text=True, check=True,
    )
    browser_results = json.loads(result.stdout)
    assert len(browser_results) == len(VECTORS)
    for (name, url, browser, expected), actual in zip(VECTORS, browser_results):
        assert actual is browser, name
        test_ol_04_boundary(name, url, browser, expected)
    differences = sum(browser != expected for _, _, browser, expected in VECTORS)
    print(f"{len(VECTORS)} vectors verified; {differences} deliberate exact fallbacks; 0 broader Python classifications")


if __name__ == "__main__":
    default_path = Path(__file__).resolve().parents[2] / "extension" / "site-rules.js"
    verify_browser_classifier(Path(sys.argv[1]) if len(sys.argv) > 1 else default_path)
