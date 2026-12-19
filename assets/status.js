// Two jobs, both best-effort: a failure here never shows an error to a visitor.
//
// 1. Wake the demo's database. Prod's free-tier database pauses after an hour without traffic,
//    and the first sign-in waits for it to resume. One request to the app's readiness check,
//    sent as soon as this page opens, starts that while the visitor reads. "no-cors" sends the
//    request without needing the app to allow this site: the response can't be read, and isn't
//    needed.
//
// 2. Fill in the status strip from prod's deployment record, which every prod deploy commits to
//    the QAsample repository. If it can't be read, the strip stays hidden.

const DEMO_URL = 'https://ca-contractdemo-prod.yellowbeach-8e367f78.centralus.azurecontainerapps.io';
const RECORD_URL = 'https://raw.githubusercontent.com/iangchan/QAsample/main/tests/ContractDemo.E2E/environments/prod.json';
const REPO_URL = 'https://github.com/iangchan/QAsample';

function wakeDemo() {
  fetch(`${DEMO_URL}/health/ready`, { mode: 'no-cors', cache: 'no-store', keepalive: true }).catch(() => {});
}

async function fillStatus() {
  const strip = document.querySelector('[data-testid="status-strip"]');
  if (!strip) return;

  try {
    const response = await fetch(RECORD_URL, { cache: 'no-store' });
    if (!response.ok) return;
    const { deployment } = await response.json();
    const { version, commitSha, deployedAt, workflowRun } = deployment ?? {};
    if (!version || !commitSha || !deployedAt) return;
    const deployed = new Date(deployedAt);
    if (Number.isNaN(deployed.getTime())) return;

    // The version links to the run that deployed it, but only to a run in this repository.
    const versionLink = strip.querySelector('[data-field="version"]');
    versionLink.textContent = version;
    if (typeof workflowRun === 'string' && workflowRun.startsWith(`${REPO_URL}/actions/runs/`)) {
      versionLink.href = workflowRun;
    }

    const time = strip.querySelector('[data-field="deployedAt"]');
    time.dateTime = deployed.toISOString();
    time.textContent = deployed.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });

    const commit = strip.querySelector('[data-field="commit"]');
    commit.textContent = commitSha.slice(0, 7);
    commit.href = `${REPO_URL}/commit/${commitSha}`;

    strip.hidden = false;
  } catch {
    // Offline, blocked or malformed: leave the strip hidden.
  }
}

// GitHub doesn't serve the CI badge for a private repository, and it can fail like any image.
// A broken image is worse than none, so the badge removes itself if it doesn't load.
function hideBrokenBadge() {
  const badge = document.querySelector('[data-field="badge"]');
  const img = badge?.querySelector('img');
  if (!img) return;
  const hide = () => badge.remove();
  if (img.complete && img.naturalWidth === 0) hide();
  else img.addEventListener('error', hide, { once: true });
}

wakeDemo();
hideBrokenBadge();
fillStatus();
