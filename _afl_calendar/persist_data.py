"""Persist only changed game datasets, without daily timestamp-only commits."""
import json, subprocess
from pathlib import Path

def run(*args, **kwargs):
    return subprocess.run(args, check=True, text=True, **kwargs)

def main():
    root = Path(__file__).resolve().parents[1]
    import os
    os.chdir(root)
    old = json.loads(run('git', 'show', 'HEAD:afl-calendar/manifest.json', capture_output=True).stdout)
    new = json.loads(Path('afl-calendar/manifest.json').read_text(encoding='utf-8'))
    if old['version'] == new['version']:
        print('Game data unchanged; no repository commit needed. Fresh check time is included in this deployment.')
        return
    run('git', 'config', 'user.name', 'github-actions[bot]')
    run('git', 'config', 'user.email', '41898282+github-actions[bot]@users.noreply.github.com')
    run('git', 'add', 'afl-calendar/data.json', 'afl-calendar/data.js', 'afl-calendar/manifest.json')
    run('git', 'commit', '-m', 'Update AFL calendar results')
    # Never force push. If main changes concurrently, fail and retry the workflow
    # against the latest main instead of overwriting another site's changes.
    run('git', 'push', 'origin', 'HEAD:main')

if __name__ == '__main__': main()
